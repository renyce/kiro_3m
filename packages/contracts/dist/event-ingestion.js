import { z } from 'zod';
import { ContentLocaleSchema, ExhibitContentBundleSchema, } from './companion-chat.js';
import { ContentVersionSchema, ImmutableContentRecordIdSchema, SchemaVersionSchema, assertContentCompatibility, } from './content-versioning.js';
import { CurrentAnswerInputSchema, createOutboxEvent, UuidV7Schema, } from './offline-storage.js';
import { SessionIdSchema, systemClock } from './session.js';
const IsoDateTimeSchema = z.iso.datetime({ offset: true });
const EventCommonFields = {
    eventId: UuidV7Schema,
    sessionId: SessionIdSchema,
    exhibitId: ImmutableContentRecordIdSchema,
    occurredAt: IsoDateTimeSchema,
    schemaVersion: SchemaVersionSchema,
    contentVersion: ContentVersionSchema,
    locale: ContentLocaleSchema,
};
export const ExhibitOpenedEventSchema = z
    .object({
    ...EventCommonFields,
    eventType: z.literal('EXHIBIT_OPENED'),
    payload: z.object({}).strict(),
})
    .strict()
    .readonly();
export const BehaviorAnswerSetEventSchema = z
    .object({
    ...EventCommonFields,
    eventType: z.literal('BEHAVIOR_ANSWER_SET'),
    payload: z
        .object({
        questionId: ImmutableContentRecordIdSchema,
        optionId: ImmutableContentRecordIdSchema,
        traitMappingVersion: ContentVersionSchema,
    })
        .strict(),
})
    .strict()
    .readonly();
/** Deliberately carries no raw question text. */
export const FollowUpAcceptedEventSchema = z
    .object({
    ...EventCommonFields,
    eventType: z.literal('FOLLOW_UP_ACCEPTED'),
    payload: z.object({}).strict(),
})
    .strict()
    .readonly();
export const CompanionChatEventSchema = z.discriminatedUnion('eventType', [
    ExhibitOpenedEventSchema,
    BehaviorAnswerSetEventSchema,
    FollowUpAcceptedEventSchema,
]);
export class EventIngestionError extends Error {
    issue;
    constructor(issue, message) {
        super(message);
        this.issue = issue;
        this.name = 'EventIngestionError';
    }
}
function eventIdentity(event) {
    return JSON.stringify(event);
}
function immutableState(input) {
    return Object.freeze({
        sessionId: input.sessionId,
        visitedExhibitIds: Object.freeze([...input.visits].sort()),
        answers: Object.freeze([...input.answers.values()]
            .sort((left, right) => left.exhibitId.localeCompare(right.exhibitId))
            .map((answer) => Object.freeze({ ...answer }))),
        acceptedFollowUpCount: input.followUps,
    });
}
/** Reference repository semantics; a DynamoDB adapter can implement the same atomic boundary. */
export class InMemoryCompanionEventRepository {
    clock;
    beforeCommit;
    #events = new Map();
    #visits = new Map();
    #answers = new Map();
    #followUps = new Map();
    constructor(clock = systemClock, beforeCommit) {
        this.clock = clock;
        this.beforeCommit = beforeCommit;
    }
    async applyIfSessionActive(input) {
        this.beforeCommit?.();
        if (this.clock.now().getTime() >= Date.parse(input.expiresAt))
            return undefined;
        const { event, receivedAt } = input;
        const key = `${event.sessionId}:${event.eventId}`;
        const identity = eventIdentity(event);
        const existing = this.#events.get(key);
        if (existing !== undefined) {
            if (existing !== identity) {
                throw new EventIngestionError('IDEMPOTENCY_COLLISION', 'An event ID was reused with different content');
            }
            return Object.freeze({
                status: 'DUPLICATE',
                answerProjectionChanged: false,
                state: this.#state(event.sessionId),
            });
        }
        const visits = this.#visits.get(event.sessionId) ?? new Set();
        const answers = this.#answers.get(event.sessionId) ?? new Map();
        let followUps = this.#followUps.get(event.sessionId) ?? 0;
        let answerProjectionChanged = false;
        if (event.eventType === 'EXHIBIT_OPENED') {
            visits.add(event.exhibitId);
        }
        else if (event.eventType === 'BEHAVIOR_ANSWER_SET') {
            const previous = answers.get(event.exhibitId);
            const next = Object.freeze({
                exhibitId: event.exhibitId,
                questionId: event.payload.questionId,
                optionId: event.payload.optionId,
                traitMappingVersion: event.payload.traitMappingVersion,
                occurredAt: event.occurredAt,
                receivedAt,
                eventId: event.eventId,
            });
            answerProjectionChanged =
                previous?.questionId !== next.questionId ||
                    previous.optionId !== next.optionId ||
                    previous.traitMappingVersion !== next.traitMappingVersion;
            answers.set(event.exhibitId, next);
        }
        else {
            followUps += 1;
        }
        this.#events.set(key, identity);
        this.#visits.set(event.sessionId, visits);
        this.#answers.set(event.sessionId, answers);
        this.#followUps.set(event.sessionId, followUps);
        return Object.freeze({
            status: 'APPLIED',
            answerProjectionChanged,
            state: this.#state(event.sessionId),
        });
    }
    get appliedEventCount() {
        return this.#events.size;
    }
    #state(sessionId) {
        return immutableState({
            sessionId,
            visits: this.#visits.get(sessionId) ?? new Set(),
            answers: this.#answers.get(sessionId) ?? new Map(),
            followUps: this.#followUps.get(sessionId) ?? 0,
        });
    }
}
function validateApprovedScope(event, bundle) {
    const parsed = ExhibitContentBundleSchema.parse(bundle);
    assertContentCompatibility(event, {
        supportedSchemaVersion: parsed.schemaVersion,
        contentVersion: parsed.contentVersion,
        locale: parsed.locale,
        exhibitId: parsed.exhibitId,
    });
    if (parsed.status !== 'APPROVED' || parsed.retiredAt !== undefined) {
        throw new EventIngestionError('CONTENT_UNAVAILABLE', 'Event content is not active and approved');
    }
    if (event.eventType === 'BEHAVIOR_ANSWER_SET') {
        const question = parsed.behavioralQuestion;
        const optionApproved = question.options.some((option) => option.optionId === event.payload.optionId);
        if (question.status !== 'APPROVED' ||
            question.questionId !== event.payload.questionId ||
            question.traitMappingVersion !== event.payload.traitMappingVersion ||
            !optionApproved) {
            throw new EventIngestionError('UNAPPROVED_ANSWER', 'Answer event did not match an approved option and mapping version');
        }
    }
    return parsed;
}
export class CompanionEventIngestionService {
    expiry;
    content;
    events;
    traits;
    clock;
    constructor(expiry, content, events, traits, clock = systemClock) {
        this.expiry = expiry;
        this.content = content;
        this.events = events;
        this.traits = traits;
        this.clock = clock;
    }
    async ingest(locator, input) {
        const event = CompanionChatEventSchema.parse(input);
        return this.expiry.withAuthorizedMutation(locator, async (session) => {
            if (event.sessionId !== session.sessionId) {
                throw new EventIngestionError('SESSION_MISMATCH', 'Event session does not match locator');
            }
            if (Date.parse(event.occurredAt) >= Date.parse(session.expiresAt)) {
                throw new EventIngestionError('EVENT_AFTER_EXPIRY', 'Event occurred after session expiry');
            }
            const bundle = await this.content.loadApprovedBundle({
                exhibitId: event.exhibitId,
                contentVersion: event.contentVersion,
                locale: event.locale,
            });
            if (bundle === undefined) {
                throw new EventIngestionError('CONTENT_UNAVAILABLE', 'Approved event content is unavailable');
            }
            validateApprovedScope(event, bundle);
            const completionSession = await this.expiry.authorize(locator);
            if (completionSession.sessionId !== session.sessionId ||
                completionSession.expiresAt !== session.expiresAt) {
                throw new EventIngestionError('SESSION_MISMATCH', 'Session changed during event validation');
            }
            const receivedAt = this.clock.now().toISOString();
            if (Date.parse(receivedAt) >= Date.parse(completionSession.expiresAt)) {
                throw new EventIngestionError('EVENT_AFTER_EXPIRY', 'Server received event after session expiry');
            }
            const result = await this.events.applyIfSessionActive({
                event,
                receivedAt,
                expiresAt: completionSession.expiresAt,
            });
            if (result === undefined) {
                throw new EventIngestionError('EVENT_AFTER_EXPIRY', 'Event transaction reached the session expiry boundary');
            }
            if (result.answerProjectionChanged) {
                const recomputed = await this.traits.recomputeIfSessionActive({
                    sessionId: event.sessionId,
                    answers: result.state.answers,
                    expiresAt: completionSession.expiresAt,
                });
                if (!recomputed) {
                    throw new EventIngestionError('EVENT_AFTER_EXPIRY', 'Trait projection reached the session expiry boundary');
                }
            }
            return result;
        });
    }
}
/** Emits only approved identifiers; accepted follow-ups never include question text. */
export class CompanionChatClientEventEmitter {
    options;
    #sessionId;
    #now;
    constructor(options) {
        this.options = options;
        this.#sessionId = SessionIdSchema.parse(options.sessionId);
        this.#now = options.now ?? (() => new Date());
    }
    emitExhibitOpened(bundle) {
        return this.options.storage.enqueueEvent(this.#event(ExhibitContentBundleSchema.parse(bundle), 'EXHIBIT_OPENED', {}));
    }
    async emitBehaviorAnswerSet(bundleInput, optionId) {
        const bundle = ExhibitContentBundleSchema.parse(bundleInput);
        const question = bundle.behavioralQuestion;
        const option = question.options.find((candidate) => candidate.optionId === optionId);
        if (bundle.status !== 'APPROVED' || question.status !== 'APPROVED' || option === undefined) {
            throw new EventIngestionError('UNAPPROVED_ANSWER', 'Client can emit approved options only');
        }
        const occurredAt = this.#now().toISOString();
        const event = this.#event(bundle, 'BEHAVIOR_ANSWER_SET', {
            questionId: question.questionId,
            optionId: option.optionId,
            traitMappingVersion: question.traitMappingVersion,
        }, occurredAt);
        const answer = CurrentAnswerInputSchema.parse({
            sessionId: this.#sessionId,
            exhibitId: bundle.exhibitId,
            questionId: question.questionId,
            optionId: option.optionId,
            traitMappingVersion: question.traitMappingVersion,
            occurredAt,
            schemaVersion: bundle.schemaVersion,
            contentVersion: bundle.contentVersion,
            locale: bundle.locale,
        });
        return (await this.options.storage.saveCurrentAnswer(answer, event)).event;
    }
    emitFollowUpAccepted(bundle) {
        return this.options.storage.enqueueEvent(this.#event(ExhibitContentBundleSchema.parse(bundle), 'FOLLOW_UP_ACCEPTED', {}));
    }
    #event(bundle, eventType, payload, occurredAt = this.#now().toISOString()) {
        return createOutboxEvent({
            eventType,
            sessionId: this.#sessionId,
            exhibitId: bundle.exhibitId,
            occurredAt,
            payload,
            schemaVersion: bundle.schemaVersion,
            contentVersion: bundle.contentVersion,
            locale: bundle.locale,
        }, { ...this.options.uuid, now: Date.parse(occurredAt) });
    }
}
export function toCompanionChatEvent(event) {
    return CompanionChatEventSchema.parse({
        eventId: event.eventId,
        eventType: event.eventType,
        sessionId: event.sessionId,
        exhibitId: event.exhibitId,
        occurredAt: event.occurredAt,
        payload: event.payload,
        schemaVersion: event.schemaVersion,
        contentVersion: event.contentVersion,
        locale: event.locale,
    });
}
export function compatibilityExpectationForBundle(bundle) {
    const parsed = ExhibitContentBundleSchema.parse(bundle);
    return Object.freeze({
        supportedSchemaVersion: parsed.schemaVersion,
        contentVersion: parsed.contentVersion,
        locale: parsed.locale,
        exhibitId: parsed.exhibitId,
    });
}
//# sourceMappingURL=event-ingestion.js.map