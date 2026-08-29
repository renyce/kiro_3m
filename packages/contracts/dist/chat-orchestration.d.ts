import { type ChatWrapperBundle, type CuratedChatResponse, type DepthMode, type ExhibitContentBundle } from './companion-chat.js';
import type { SessionExpiryMiddleware } from './expiry-middleware.js';
import { BedrockRerankingAdapter } from './bedrock-adapter.js';
import { CircuitBreaker } from './fallback-ranking.js';
import { type RetrievalThresholds } from './retrieval.js';
import { OpaqueExhibitCodeResolver, type ResolvedExhibitScope } from './routing.js';
export interface ChatContentRepository {
    /** Returns one current active-manifest snapshot. */
    loadActiveManifest(locale: 'en'): Promise<unknown>;
    /** Returns exact UTF-8 bytes from an immutable publication key. */
    loadImmutableObject(key: string): Promise<{
        readonly body: string;
    } | undefined>;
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
export type ChatOrchestrationIssue = 'RATE_LIMITED' | 'CONTENT_UNAVAILABLE' | 'PROVENANCE_REJECTED';
export declare class ChatOrchestrationError extends Error {
    readonly issue: ChatOrchestrationIssue;
    constructor(issue: ChatOrchestrationIssue, message: string);
}
export interface ProvenanceGateInput {
    readonly response: unknown;
    readonly bundle: ExhibitContentBundle;
    readonly wrappers: ChatWrapperBundle;
    readonly expectedExpiresAt: string;
    readonly expectedWrapperId: string;
}
/** Reconstructs every guest-visible factual fragment and rejects any mismatch. */
export declare function enforceCuratedResponseProvenance(input: ProvenanceGateInput): CuratedChatResponse;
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
/** Bedrock can reorder allowlisted IDs; all output text is reconstructed locally. */
export declare class DeterministicChatOrchestrator {
    #private;
    private readonly options;
    constructor(options: DeterministicChatOrchestratorOptions);
    answer(request: CuratedChatRequest): Promise<CuratedChatResponse>;
    private rank;
    private createResponse;
}
//# sourceMappingURL=chat-orchestration.d.ts.map