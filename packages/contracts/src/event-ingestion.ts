import { z } from 'zod';

import {
  ContentLocaleSchema,
  ExhibitContentBundleSchema,
  type ExhibitContentBundle,
} from './companion-chat.js';
import {
  ContentVersionSchema,
  ImmutableContentRecordIdSchema,
  SchemaVersionSchema,
  assertContentCompatibility,
  type ContentCompatibilityExpectation,
} from './content-versioning.js';
import type { SessionExpiryMiddleware } from './expiry-middleware.js';
import {
  CurrentAnswerInputSchema,
  createOutboxEvent,
  UuidV7Schema,
  type CompanionChatOfflineStorage,
  type OutboxEventDraft,
  type QueuedOutboxEvent,
  type UuidV7Options,
} from './offline-storage.js';
import { SessionIdSchema, type ServerClock, systemClock } from './session.js';

const IsoDateTimeSchema = z.iso.datetime({ offset: true });
const EventCommonFields = {
  eventId: UuidV7Schema,
  sessionId: SessionIdSchema,
  exhibitId: ImmutableContentRecordIdSchema,
  occurredAt: IsoDateTimeSchema,
  schemaVersion: SchemaVersionSchema,
  contentVersion: ContentVersionSchema,
  locale: ContentLocaleSchema,
} as const;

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
export type CompanionChatEvent = z.infer<typeof CompanionChatEventSchema>;

export interface CanonicalAnswer {
  readonly exhibitId: string;
  readonly questionId: string;
  readonly optionId: string;
  readonly traitMappingVersion: string;
  readonly occurredAt: string;
  readonly receivedAt: string;
  readonly eventId: string;
}

export interface CanonicalCompanionState {
  readonly sessionId: string;
  readonly visitedExhibitIds: readonly string[];
  readonly answers: readonly CanonicalAnswer[];
  readonly acceptedFollowUpCount: number;
}

export type EventApplyResult =
  | {
      readonly status: 'APPLIED';
      readonly answerProjectionChanged: boolean;
      readonly state: CanonicalCompanionState;
    }
  | {
      readonly status: 'DUPLICATE';
      readonly answerProjectionChanged: false;
      readonly state: CanonicalCompanionState;
    };

export interface CompanionEventRepository {
  /** Atomically checks repository server time against expiresAt in the committing transaction. */
  applyIfSessionActive(input: {
    readonly event: CompanionChatEvent;
    readonly receivedAt: string;
    readonly expiresAt: string;
  }): Promise<EventApplyResult | undefined>;
}

export interface EventContentRepository {
  loadApprovedBundle(input: {
    readonly exhibitId: string;
    readonly contentVersion: string;
    readonly locale: 'en';
  }): Promise<ExhibitContentBundle | undefined>;
}

export interface TraitProjectionRecomputer {
  /** Must conditionally reject when repository server time is at or after expiresAt. */
  recomputeIfSessionActive(input: {
    readonly sessionId: string;
    readonly answers: readonly CanonicalAnswer[];
    readonly expiresAt: string;
  }): Promise<boolean>;
}

export class EventIngestionError extends Error {
  constructor(
    readonly issue:
      | 'SESSION_MISMATCH'
      | 'EVENT_AFTER_EXPIRY'
      | 'CONTENT_UNAVAILABLE'
      | 'UNAPPROVED_ANSWER'
      | 'IDEMPOTENCY_COLLISION',
    message: string,
  ) {
    super(message);
    this.name = 'EventIngestionError';
  }
}

function eventIdentity(event: CompanionChatEvent): string {
  return JSON.stringify(event);
}

function immutableState(input: {
  sessionId: string;
  visits: Set<string>;
  answers: Map<string, CanonicalAnswer>;
  followUps: number;
}): CanonicalCompanionState {
  return Object.freeze({
    sessionId: input.sessionId,
    visitedExhibitIds: Object.freeze([...input.visits].sort()),
    answers: Object.freeze(
      [...input.answers.values()]
        .sort((left, right) => left.exhibitId.localeCompare(right.exhibitId))
        .map((answer) => Object.freeze({ ...answer })),
    ),
    acceptedFollowUpCount: input.followUps,
  });
}

/** Reference repository semantics; a DynamoDB adapter can implement the same atomic boundary. */
export class InMemoryCompanionEventRepository implements CompanionEventRepository {
  readonly #events = new Map<string, string>();
  readonly #visits = new Map<string, Set<string>>();
  readonly #answers = new Map<string, Map<string, CanonicalAnswer>>();
  readonly #followUps = new Map<string, number>();

  constructor(
    private readonly clock: ServerClock = systemClock,
    private readonly beforeCommit?: () => void,
  ) {}

  async applyIfSessionActive(input: {
    readonly event: CompanionChatEvent;
    readonly receivedAt: string;
    readonly expiresAt: string;
  }): Promise<EventApplyResult | undefined> {
    this.beforeCommit?.();
    if (this.clock.now().getTime() >= Date.parse(input.expiresAt)) return undefined;
    const { event, receivedAt } = input;
    const key = `${event.sessionId}:${event.eventId}`;
    const identity = eventIdentity(event);
    const existing = this.#events.get(key);
    if (existing !== undefined) {
      if (existing !== identity) {
        throw new EventIngestionError(
          'IDEMPOTENCY_COLLISION',
          'An event ID was reused with different content',
        );
      }
      return Object.freeze({
        status: 'DUPLICATE',
        answerProjectionChanged: false,
        state: this.#state(event.sessionId),
      });
    }

    const visits = this.#visits.get(event.sessionId) ?? new Set<string>();
    const answers = this.#answers.get(event.sessionId) ?? new Map<string, CanonicalAnswer>();
    let followUps = this.#followUps.get(event.sessionId) ?? 0;
    let answerProjectionChanged = false;

    if (event.eventType === 'EXHIBIT_OPENED') {
      visits.add(event.exhibitId);
    } else if (event.eventType === 'BEHAVIOR_ANSWER_SET') {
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
    } else {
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

  get appliedEventCount(): number {
    return this.#events.size;
  }

  #state(sessionId: string): CanonicalCompanionState {
    return immutableState({
      sessionId,
      visits: this.#visits.get(sessionId) ?? new Set<string>(),
      answers: this.#answers.get(sessionId) ?? new Map<string, CanonicalAnswer>(),
      followUps: this.#followUps.get(sessionId) ?? 0,
    });
  }
}

function validateApprovedScope(
  event: CompanionChatEvent,
  bundle: ExhibitContentBundle,
): ExhibitContentBundle {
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
    const optionApproved = question.options.some(
      (option) => option.optionId === event.payload.optionId,
    );
    if (
      question.status !== 'APPROVED' ||
      question.questionId !== event.payload.questionId ||
      question.traitMappingVersion !== event.payload.traitMappingVersion ||
      !optionApproved
    ) {
      throw new EventIngestionError(
        'UNAPPROVED_ANSWER',
        'Answer event did not match an approved option and mapping version',
      );
    }
  }
  return parsed;
}

export class CompanionEventIngestionService {
  constructor(
    private readonly expiry: SessionExpiryMiddleware,
    private readonly content: EventContentRepository,
    private readonly events: CompanionEventRepository,
    private readonly traits: TraitProjectionRecomputer,
    private readonly clock: ServerClock = systemClock,
  ) {}

  async ingest(locator: string, input: unknown): Promise<EventApplyResult> {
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
      if (
        completionSession.sessionId !== session.sessionId ||
        completionSession.expiresAt !== session.expiresAt
      ) {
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
        throw new EventIngestionError(
          'EVENT_AFTER_EXPIRY',
          'Event transaction reached the session expiry boundary',
        );
      }
      if (result.answerProjectionChanged) {
        const recomputed = await this.traits.recomputeIfSessionActive({
          sessionId: event.sessionId,
          answers: result.state.answers,
          expiresAt: completionSession.expiresAt,
        });
        if (!recomputed) {
          throw new EventIngestionError(
            'EVENT_AFTER_EXPIRY',
            'Trait projection reached the session expiry boundary',
          );
        }
      }
      return result;
    });
  }
}

interface ClientEventStorage extends Pick<
  CompanionChatOfflineStorage,
  'enqueueEvent' | 'saveCurrentAnswer'
> {}

export interface CompanionChatClientEventEmitterOptions {
  readonly sessionId: string;
  readonly storage: ClientEventStorage;
  readonly now?: () => Date;
  readonly uuid?: Omit<UuidV7Options, 'now'>;
}

/** Emits only approved identifiers; accepted follow-ups never include question text. */
export class CompanionChatClientEventEmitter {
  readonly #sessionId: string;
  readonly #now: () => Date;

  constructor(private readonly options: CompanionChatClientEventEmitterOptions) {
    this.#sessionId = SessionIdSchema.parse(options.sessionId);
    this.#now = options.now ?? (() => new Date());
  }

  emitExhibitOpened(bundle: ExhibitContentBundle): Promise<QueuedOutboxEvent> {
    return this.options.storage.enqueueEvent(
      this.#event(ExhibitContentBundleSchema.parse(bundle), 'EXHIBIT_OPENED', {}),
    );
  }

  async emitBehaviorAnswerSet(
    bundleInput: ExhibitContentBundle,
    optionId: string,
  ): Promise<QueuedOutboxEvent> {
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

  emitFollowUpAccepted(bundle: ExhibitContentBundle): Promise<QueuedOutboxEvent> {
    return this.options.storage.enqueueEvent(
      this.#event(ExhibitContentBundleSchema.parse(bundle), 'FOLLOW_UP_ACCEPTED', {}),
    );
  }

  #event(
    bundle: ExhibitContentBundle,
    eventType: OutboxEventDraft['eventType'],
    payload: OutboxEventDraft['payload'],
    occurredAt = this.#now().toISOString(),
  ): OutboxEventDraft {
    return createOutboxEvent(
      {
        eventType,
        sessionId: this.#sessionId,
        exhibitId: bundle.exhibitId,
        occurredAt,
        payload,
        schemaVersion: bundle.schemaVersion,
        contentVersion: bundle.contentVersion,
        locale: bundle.locale,
      },
      { ...this.options.uuid, now: Date.parse(occurredAt) },
    );
  }
}

export function toCompanionChatEvent(
  event: OutboxEventDraft | QueuedOutboxEvent,
): CompanionChatEvent {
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

export function compatibilityExpectationForBundle(
  bundle: ExhibitContentBundle,
): ContentCompatibilityExpectation {
  const parsed = ExhibitContentBundleSchema.parse(bundle);
  return Object.freeze({
    supportedSchemaVersion: parsed.schemaVersion,
    contentVersion: parsed.contentVersion,
    locale: parsed.locale,
    exhibitId: parsed.exhibitId,
  });
}
