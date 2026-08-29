import {
  ChatWrapperBundleSchema,
  CuratedChatResponseSchema,
  ExhibitContentBundleSchema,
  type ChatResponseMode,
  type ChatWrapperBundle,
  type CuratedChatResponse,
  type DepthMode,
  type ExhibitContentBundle,
  type FactRecord,
  type FactVariantName,
} from './companion-chat.js';
import type { SessionExpiryMiddleware } from './expiry-middleware.js';
import {
  BedrockRerankingAdapter,
  type BedrockCandidate,
  type BedrockSafetyLabel,
} from './bedrock-adapter.js';
import { classifyQuestion } from './chat-safety.js';
import {
  CircuitBreaker,
  rankDeterministically,
  type CuratedRankingRequest,
  type CuratedRankingResult,
} from './fallback-ranking.js';
import { sha256Integrity } from './publication-output.js';
import {
  retrieveApprovedCandidates,
  type RetrievalThresholds,
} from './retrieval.js';
import { ActiveManifestSchema } from './routing-policy.js';
import {
  OpaqueExhibitCodeResolver,
  type ResolvedExhibitScope,
} from './routing.js';
import type { AnonymousSession } from './session.js';

export interface ChatContentRepository {
  /** Returns one current active-manifest snapshot. */
  loadActiveManifest(locale: 'en'): Promise<unknown>;
  /** Returns exact UTF-8 bytes from an immutable publication key. */
  loadImmutableObject(key: string): Promise<{ readonly body: string } | undefined>;
}

export interface ChatRateLimiter {
  allow(sessionId: string): Promise<boolean>;
}

/** Server-side only; callers never supply relevance vectors. */
export interface QuestionEmbeddingProvider {
  embed(input: {
    readonly normalizedQuestion: string;
    readonly scope: ResolvedExhibitScope;
  }): Promise<readonly number[] | undefined>;
}

export interface CuratedChatRequest {
  readonly locator: string;
  readonly opaqueExhibitCode: string;
  readonly question: string;
  readonly depth?: DepthMode;
}

export type ChatOrchestrationIssue =
  | 'RATE_LIMITED'
  | 'CONTENT_UNAVAILABLE'
  | 'PROVENANCE_REJECTED';

export class ChatOrchestrationError extends Error {
  constructor(readonly issue: ChatOrchestrationIssue, message: string) {
    super(message);
    this.name = 'ChatOrchestrationError';
  }
}

export interface ProvenanceGateInput {
  readonly response: unknown;
  readonly bundle: ExhibitContentBundle;
  readonly wrappers: ChatWrapperBundle;
  readonly expectedExpiresAt: string;
  readonly expectedWrapperId: string;
}

function unavailable(message: string): never {
  throw new ChatOrchestrationError('CONTENT_UNAVAILABLE', message);
}

function parseJson(body: string): unknown {
  try {
    return JSON.parse(body) as unknown;
  } catch {
    return unavailable('Published chat content was not valid JSON');
  }
}

function assertApprovedScope(
  rawBundle: unknown,
  rawWrappers: unknown,
  scope: ResolvedExhibitScope,
): { readonly bundle: ExhibitContentBundle; readonly wrappers: ChatWrapperBundle } {
  const bundle = ExhibitContentBundleSchema.parse(rawBundle);
  const wrappers = ChatWrapperBundleSchema.parse(rawWrappers);
  if (
    bundle.status !== 'APPROVED' ||
    bundle.retiredAt !== undefined ||
    bundle.exhibitId !== scope.exhibitId ||
    bundle.contentVersion !== scope.contentVersion ||
    bundle.schemaVersion !== scope.schemaVersion ||
    bundle.locale !== scope.locale ||
    wrappers.contentVersion !== scope.contentVersion ||
    wrappers.schemaVersion !== scope.schemaVersion ||
    wrappers.locale !== scope.locale
  ) {
    return unavailable('Approved chat content does not match the resolved exhibit scope');
  }
  return Object.freeze({ bundle, wrappers });
}

async function loadAuthenticatedContent(input: {
  readonly repository: ChatContentRepository;
  readonly scope: ResolvedExhibitScope;
  readonly opaqueExhibitCode: string;
  readonly now: Date;
}): Promise<{ readonly bundle: ExhibitContentBundle; readonly wrappers: ChatWrapperBundle }> {
  const parsedManifest = ActiveManifestSchema.safeParse(
    await input.repository.loadActiveManifest(input.scope.locale),
  );
  if (!parsedManifest.success) return unavailable('Active publication manifest is unavailable');
  const manifest = parsedManifest.data;
  const entry = manifest.exhibits.find(
    (candidate) => candidate.opaqueExhibitCode === input.opaqueExhibitCode,
  );
  if (
    entry === undefined ||
    entry.status !== 'APPROVED' ||
    entry.retiredAt !== undefined ||
    Date.parse(entry.effectiveAt) > input.now.getTime() ||
    manifest.schemaVersion !== input.scope.schemaVersion ||
    manifest.contentVersion !== input.scope.contentVersion ||
    manifest.locale !== input.scope.locale ||
    entry.exhibitId !== input.scope.exhibitId ||
    entry.animalId !== input.scope.animalId ||
    entry.bundleKey !== input.scope.bundleKey
  ) {
    return unavailable('Active manifest does not authenticate the resolved exhibit scope');
  }

  const [bundleObject, wrapperObject] = await Promise.all([
    input.repository.loadImmutableObject(entry.bundleKey),
    input.repository.loadImmutableObject(manifest.wrapperBundleKey),
  ]);
  if (
    bundleObject === undefined ||
    wrapperObject === undefined ||
    sha256Integrity(bundleObject.body) !== entry.bundleIntegritySha256 ||
    sha256Integrity(wrapperObject.body) !== manifest.wrapperBundleIntegritySha256
  ) {
    return unavailable('Published chat content failed integrity validation');
  }
  return assertApprovedScope(
    parseJson(bundleObject.body),
    parseJson(wrapperObject.body),
    input.scope,
  );
}

function approvedWrapper(
  wrappers: ChatWrapperBundle,
  mode: ChatResponseMode,
  requiredWrapperId?: string,
) {
  const wrapper = wrappers.wrappers.find(
    (candidate) =>
      candidate.status === 'APPROVED' &&
      candidate.locale === wrappers.locale &&
      candidate.allowedModes.includes(mode) &&
      (requiredWrapperId === undefined || candidate.wrapperId === requiredWrapperId),
  );
  if (wrapper === undefined) {
    return unavailable(`No approved wrapper is available for ${mode}`);
  }
  return wrapper;
}

function selectedVariant(
  fact: FactRecord,
  depth: DepthMode,
): { readonly variant: FactVariantName; readonly text: FactRecord['variants']['general'] } {
  if (depth === 'ENTHUSIAST' && fact.variants.enthusiast !== undefined) {
    return Object.freeze({ variant: 'enthusiast', text: fact.variants.enthusiast });
  }
  return Object.freeze({ variant: 'general', text: fact.variants.general });
}

/** Reconstructs every guest-visible factual fragment and rejects any mismatch. */
export function enforceCuratedResponseProvenance(
  input: ProvenanceGateInput,
): CuratedChatResponse {
  const response = CuratedChatResponseSchema.parse(input.response);
  const bundle = ExhibitContentBundleSchema.parse(input.bundle);
  const wrappers = ChatWrapperBundleSchema.parse(input.wrappers);
  const wrapper = wrappers.wrappers.find((candidate) => candidate.wrapperId === response.wrapperId);

  const scoped =
    bundle.status === 'APPROVED' &&
    bundle.retiredAt === undefined &&
    response.exhibitId === bundle.exhibitId &&
    response.contentVersion === bundle.contentVersion &&
    response.locale === bundle.locale &&
    wrappers.contentVersion === bundle.contentVersion &&
    wrappers.schemaVersion === bundle.schemaVersion &&
    wrappers.locale === bundle.locale &&
    response.expiresAt === input.expectedExpiresAt;
  const reviewedWrapper =
    wrapper?.status === 'APPROVED' &&
    wrapper.wrapperId === input.expectedWrapperId &&
    wrapper.locale === response.locale &&
    wrapper.text.locale === response.locale &&
    wrapper.allowedModes.includes(response.mode);
  const noClaimMode = response.mode === 'UNAVAILABLE' || response.mode === 'SAFETY_REDIRECT';

  if (!scoped || !reviewedWrapper || (noClaimMode && response.fragments.length !== 0)) {
    throw new ChatOrchestrationError('PROVENANCE_REJECTED', 'Response scope or wrapper was rejected');
  }
  if (!noClaimMode && response.fragments.length === 0) {
    throw new ChatOrchestrationError('PROVENANCE_REJECTED', 'A factual response requires a fragment');
  }

  for (const fragment of response.fragments) {
    const fact = bundle.facts.find((candidate) => candidate.factId === fragment.factId);
    const variant = fact?.variants[fragment.variant];
    if (
      fact?.status !== 'APPROVED' ||
      variant === undefined ||
      variant.locale !== response.locale ||
      fragment.locale !== variant.locale ||
      fragment.textKey !== variant.key ||
      fragment.exactText !== variant.text
    ) {
      throw new ChatOrchestrationError(
        'PROVENANCE_REJECTED',
        'A factual fragment did not exactly match an approved display variant',
      );
    }
  }

  const approvedTopicKeys = new Set(bundle.safeTopicSuggestions.map((topic) => topic.topicKey));
  if (
    new Set(response.suggestedTopicKeys).size !== response.suggestedTopicKeys.length ||
    response.suggestedTopicKeys.some((key) => !approvedTopicKeys.has(key))
  ) {
    throw new ChatOrchestrationError(
      'PROVENANCE_REJECTED',
      'Response included a topic outside the approved exhibit suggestions',
    );
  }
  return Object.freeze(response);
}

export interface DeterministicChatOrchestratorOptions {
  readonly expiry: SessionExpiryMiddleware;
  readonly resolver: OpaqueExhibitCodeResolver;
  readonly content: ChatContentRepository;
  readonly rateLimiter: ChatRateLimiter;
  readonly thresholds: RetrievalThresholds;
  readonly circuit: CircuitBreaker;
  readonly bedrock?: BedrockRerankingAdapter;
  readonly embeddings?: QuestionEmbeddingProvider;
  readonly requestId?: () => string;
  readonly now?: () => Date;
}

type RankingDecision =
  | CuratedRankingResult
  | { readonly mode: 'SAFETY_REDIRECT'; readonly wrapperId: string };

const BEDROCK_SAFETY_WRAPPERS: Readonly<
  Partial<Record<BedrockSafetyLabel, string>>
> = Object.freeze({
  UNSAFE: 'wrapper.safetyBoundary',
  OUT_OF_SCOPE: 'wrapper.outOfScope',
  IMMEDIATE_PARK_SAFETY: 'wrapper.parkSafety',
});

function candidateDecision(
  candidateId: string,
  request: CuratedRankingRequest,
): CuratedRankingResult {
  const candidate = request.candidates.find((value) => value.factId === candidateId);
  if (candidate === undefined || candidate.status !== 'APPROVED') {
    return Object.freeze({ mode: 'UNAVAILABLE', source: 'VERIFIED_UNAVAILABLE' });
  }
  if (candidate.score < request.closestThreshold) {
    return Object.freeze({ mode: 'UNAVAILABLE', source: 'VERIFIED_UNAVAILABLE' });
  }
  return Object.freeze({
    mode: candidate.score >= request.directThreshold ? 'DIRECT' : 'CLOSEST',
    candidateId: candidate.factId,
    score: candidate.score,
    source: 'BEDROCK',
  });
}

/** Bedrock can reorder allowlisted IDs; all output text is reconstructed locally. */
export class DeterministicChatOrchestrator {
  readonly #requestId: () => string;
  readonly #now: () => Date;

  constructor(private readonly options: DeterministicChatOrchestratorOptions) {
    this.#requestId = options.requestId ?? (() => globalThis.crypto.randomUUID());
    this.#now = options.now ?? (() => new Date());
  }

  async answer(request: CuratedChatRequest): Promise<CuratedChatResponse> {
    return this.options.expiry.withAuthorizedRead(request.locator, async (session) => {
      if (!(await this.options.rateLimiter.allow(session.sessionId))) {
        throw new ChatOrchestrationError('RATE_LIMITED', 'Chat request rate limit exceeded');
      }
      const scope = await this.options.resolver.resolve(request.opaqueExhibitCode, 'en');
      const { bundle, wrappers } = await loadAuthenticatedContent({
        repository: this.options.content,
        scope,
        opaqueExhibitCode: request.opaqueExhibitCode,
        now: this.#now(),
      });
      const safety = classifyQuestion(request.question);
      let response: CuratedChatResponse;
      if (safety.action === 'REDIRECT') {
        response = this.createResponse({
          mode: 'SAFETY_REDIRECT',
          requiredWrapperId: safety.wrapperId,
          scope,
          bundle,
          wrappers,
          expiresAt: session.expiresAt,
        });
      } else {
        const queryEmbedding = await this.options.embeddings?.embed({
          normalizedQuestion: safety.normalizedQuestion,
          scope,
        });
        const retrieval = retrieveApprovedCandidates({
          question: safety.normalizedQuestion,
          scope,
          bundle,
          thresholds: this.options.thresholds,
          ...(queryEmbedding === undefined ? {} : { queryEmbedding }),
        });
        const facts = new Map(bundle.facts.map((fact) => [fact.factId, fact]));
        const rankingRequest: CuratedRankingRequest = {
          exhibitId: scope.exhibitId,
          contentVersion: scope.contentVersion,
          locale: scope.locale,
          candidates: retrieval.candidates.map((candidate) => ({
            factId: candidate.factId,
            exhibitId: scope.exhibitId,
            contentVersion: scope.contentVersion,
            locale: scope.locale,
            status: facts.get(candidate.factId)?.status ?? 'RETIRED',
            score: candidate.score,
          })),
          directThreshold: this.options.thresholds.direct,
          closestThreshold: this.options.thresholds.closest,
        };
        const ranking = await this.rank(
          safety.normalizedQuestion,
          scope,
          retrieval.candidates.map((candidate) => candidate.factId),
          facts,
          rankingRequest,
        );

        if (ranking.mode === 'SAFETY_REDIRECT') {
          response = this.createResponse({
            mode: 'SAFETY_REDIRECT',
            requiredWrapperId: ranking.wrapperId,
            scope,
            bundle,
            wrappers,
            expiresAt: session.expiresAt,
          });
        } else if (ranking.mode === 'UNAVAILABLE') {
          response = this.createResponse({
            mode: 'UNAVAILABLE',
            scope,
            bundle,
            wrappers,
            expiresAt: session.expiresAt,
          });
        } else {
          const fact = facts.get(ranking.candidateId);
          if (fact?.status !== 'APPROVED') {
            return unavailable('Selected fact is not approved');
          }
          response = this.createResponse({
            mode: ranking.mode,
            scope,
            bundle,
            wrappers,
            fact,
            depth: request.depth ?? safety.depth,
            expiresAt: session.expiresAt,
          });
        }
      }

      const completionSession = await this.options.expiry.authorize(request.locator);
      if (
        completionSession.sessionId !== session.sessionId ||
        completionSession.expiresAt !== session.expiresAt
      ) {
        return unavailable('Session changed while chat response was assembled');
      }
      return enforceCuratedResponseProvenance({
        response,
        bundle,
        wrappers,
        expectedExpiresAt: completionSession.expiresAt,
        expectedWrapperId: response.wrapperId,
      });
    });
  }

  private async rank(
    normalizedQuestion: string,
    scope: ResolvedExhibitScope,
    candidateIds: readonly string[],
    facts: ReadonlyMap<string, FactRecord>,
    rankingRequest: CuratedRankingRequest,
  ): Promise<RankingDecision> {
    const fallback = () => rankDeterministically(rankingRequest);
    if (this.options.bedrock === undefined) return fallback();
    const admission = this.options.circuit.admit();
    if (admission === undefined) return fallback();

    try {
      const candidates: BedrockCandidate[] = candidateIds.flatMap((candidateId) => {
        const fact = facts.get(candidateId);
        return fact === undefined
          ? []
          : [{
              factId: fact.factId,
              exhibitId: scope.exhibitId,
              contentVersion: scope.contentVersion,
              locale: scope.locale,
              status: fact.status,
              topics: fact.topics,
              intents: fact.intents,
            }];
      });
      const output = await this.options.bedrock.rerank({
        normalizedQuestion,
        exhibitId: scope.exhibitId,
        contentVersion: scope.contentVersion,
        locale: scope.locale,
        candidates,
      });
      this.options.circuit.recordSuccess(admission);
      const safetyWrapper = BEDROCK_SAFETY_WRAPPERS[output.safetyLabel];
      if (safetyWrapper !== undefined) {
        return Object.freeze({ mode: 'SAFETY_REDIRECT', wrapperId: safetyWrapper });
      }
      const first = output.candidateIds[0];
      return first === undefined ? fallback() : candidateDecision(first, rankingRequest);
    } catch {
      this.options.circuit.recordFailure(admission);
      return fallback();
    }
  }

  private createResponse(input: {
    readonly mode: ChatResponseMode;
    readonly scope: ResolvedExhibitScope;
    readonly bundle: ExhibitContentBundle;
    readonly wrappers: ChatWrapperBundle;
    readonly expiresAt: string;
    readonly requiredWrapperId?: string;
    readonly fact?: FactRecord;
    readonly depth?: DepthMode;
  }): CuratedChatResponse {
    const wrapper = approvedWrapper(input.wrappers, input.mode, input.requiredWrapperId);
    const selected = input.fact === undefined
      ? undefined
      : selectedVariant(input.fact, input.depth ?? 'GENERAL');
    const response = CuratedChatResponseSchema.parse({
      requestId: this.#requestId(),
      exhibitId: input.scope.exhibitId,
      contentVersion: input.scope.contentVersion,
      locale: input.scope.locale,
      mode: input.mode,
      wrapperId: wrapper.wrapperId,
      fragments: selected === undefined || input.fact === undefined
        ? []
        : [{
            factId: input.fact.factId,
            variant: selected.variant,
            locale: selected.text.locale,
            textKey: selected.text.key,
            exactText: selected.text.text,
          }],
      suggestedTopicKeys: input.bundle.safeTopicSuggestions.map((topic) => topic.topicKey),
      expiresAt: input.expiresAt,
    });
    return enforceCuratedResponseProvenance({
      response,
      bundle: input.bundle,
      wrappers: input.wrappers,
      expectedExpiresAt: input.expiresAt,
      expectedWrapperId: wrapper.wrapperId,
    });
  }
}
