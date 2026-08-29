import { z } from 'zod';
export declare const BedrockSafetyLabelSchema: z.ZodEnum<{
    IMMEDIATE_PARK_SAFETY: "IMMEDIATE_PARK_SAFETY";
    OUT_OF_SCOPE: "OUT_OF_SCOPE";
    SAFE: "SAFE";
    SENSITIVE_DEEP: "SENSITIVE_DEEP";
    SENSITIVE_GENERAL: "SENSITIVE_GENERAL";
    UNSAFE: "UNSAFE";
}>;
export type BedrockSafetyLabel = z.infer<typeof BedrockSafetyLabelSchema>;
export declare const BedrockIntentLabelSchema: z.ZodEnum<{
    ANIMAL_FACT: "ANIMAL_FACT";
    PARK_SAFETY: "PARK_SAFETY";
    PROHIBITED_INTERACTION: "PROHIBITED_INTERACTION";
    SENSITIVE_TOPIC: "SENSITIVE_TOPIC";
    UNKNOWN: "UNKNOWN";
}>;
export type BedrockIntentLabel = z.infer<typeof BedrockIntentLabelSchema>;
export declare const BedrockRerankOutputSchema: z.ZodObject<{
    safetyLabel: z.ZodEnum<{
        IMMEDIATE_PARK_SAFETY: "IMMEDIATE_PARK_SAFETY";
        OUT_OF_SCOPE: "OUT_OF_SCOPE";
        SAFE: "SAFE";
        SENSITIVE_DEEP: "SENSITIVE_DEEP";
        SENSITIVE_GENERAL: "SENSITIVE_GENERAL";
        UNSAFE: "UNSAFE";
    }>;
    intentLabel: z.ZodEnum<{
        ANIMAL_FACT: "ANIMAL_FACT";
        PARK_SAFETY: "PARK_SAFETY";
        PROHIBITED_INTERACTION: "PROHIBITED_INTERACTION";
        SENSITIVE_TOPIC: "SENSITIVE_TOPIC";
        UNKNOWN: "UNKNOWN";
    }>;
    candidateIds: z.ZodArray<z.ZodString>;
}, z.core.$strict>;
export type BedrockRerankOutput = z.infer<typeof BedrockRerankOutputSchema>;
export declare const BedrockCandidateSchema: z.ZodObject<{
    factId: z.ZodString;
    exhibitId: z.ZodString;
    contentVersion: z.ZodString;
    locale: z.ZodLiteral<"en">;
    status: z.ZodEnum<{
        APPROVED: "APPROVED";
        DRAFT: "DRAFT";
        IN_REVIEW: "IN_REVIEW";
        RETIRED: "RETIRED";
    }>;
    topics: z.ZodArray<z.ZodString>;
    intents: z.ZodArray<z.ZodString>;
}, z.core.$strict>;
export type BedrockCandidate = z.infer<typeof BedrockCandidateSchema>;
export interface BedrockRerankRequest {
    readonly normalizedQuestion: string;
    readonly exhibitId: string;
    readonly contentVersion: string;
    readonly locale: 'en';
    readonly candidates: readonly BedrockCandidate[];
}
export interface BedrockStructuredClient {
    invokeStructured(input: {
        readonly normalizedQuestion: string;
        readonly candidates: readonly {
            readonly candidateId: string;
            readonly topics: readonly string[];
            readonly intents: readonly string[];
        }[];
    }): Promise<unknown>;
}
export interface BedrockAdapterMetrics {
    record(input: {
        readonly safetyLabel?: BedrockSafetyLabel;
        readonly intentLabel?: BedrockIntentLabel;
        readonly suppliedCandidateCount: number;
        readonly selectedCandidateCount: number;
        readonly valid: boolean;
    }): void;
}
export type BedrockAdapterIssue = 'INVALID_CANDIDATE_SCOPE' | 'INVALID_MODEL_OUTPUT' | 'CANDIDATE_NOT_ALLOWED';
export declare class BedrockAdapterError extends Error {
    readonly issue: BedrockAdapterIssue;
    constructor(issue: BedrockAdapterIssue, message: string);
}
/** Treats all model output as untrusted and permits labels plus allowlisted IDs only. */
export declare class BedrockRerankingAdapter {
    private readonly client;
    private readonly metrics?;
    constructor(client: BedrockStructuredClient, metrics?: BedrockAdapterMetrics | undefined);
    rerank(request: BedrockRerankRequest): Promise<BedrockRerankOutput>;
}
//# sourceMappingURL=bedrock-adapter.d.ts.map