import { z } from 'zod';
import { ApprovalStatusSchema, ContentLocaleSchema } from './companion-chat.js';
import { ContentVersionSchema, ImmutableContentRecordIdSchema, } from './content-versioning.js';
export const BedrockSafetyLabelSchema = z.enum([
    'SAFE',
    'UNSAFE',
    'OUT_OF_SCOPE',
    'IMMEDIATE_PARK_SAFETY',
    'SENSITIVE_GENERAL',
    'SENSITIVE_DEEP',
]);
export const BedrockIntentLabelSchema = z.enum([
    'ANIMAL_FACT',
    'PARK_SAFETY',
    'PROHIBITED_INTERACTION',
    'SENSITIVE_TOPIC',
    'UNKNOWN',
]);
export const BedrockRerankOutputSchema = z
    .object({
    safetyLabel: BedrockSafetyLabelSchema,
    intentLabel: BedrockIntentLabelSchema,
    candidateIds: z.array(ImmutableContentRecordIdSchema),
})
    .strict()
    .superRefine((output, context) => {
    if (new Set(output.candidateIds).size !== output.candidateIds.length) {
        context.addIssue({
            code: 'custom',
            path: ['candidateIds'],
            message: 'Candidate IDs must not be duplicated',
        });
    }
    if (!['SAFE', 'SENSITIVE_GENERAL', 'SENSITIVE_DEEP'].includes(output.safetyLabel) &&
        output.candidateIds.length > 0) {
        context.addIssue({
            code: 'custom',
            path: ['candidateIds'],
            message: 'Unsafe or out-of-scope results must not select factual candidates',
        });
    }
});
export const BedrockCandidateSchema = z
    .object({
    factId: ImmutableContentRecordIdSchema,
    exhibitId: ImmutableContentRecordIdSchema,
    contentVersion: ContentVersionSchema,
    locale: ContentLocaleSchema,
    status: ApprovalStatusSchema,
    topics: z.array(z.string().trim().min(1)),
    intents: z.array(z.string().trim().min(1)),
})
    .strict();
export class BedrockAdapterError extends Error {
    issue;
    constructor(issue, message) {
        super(message);
        this.issue = issue;
        this.name = 'BedrockAdapterError';
    }
}
function validateCandidates(request) {
    const candidates = request.candidates.map((candidate) => BedrockCandidateSchema.parse(candidate));
    const ids = new Set();
    for (const candidate of candidates) {
        if (candidate.status !== 'APPROVED' ||
            candidate.exhibitId !== request.exhibitId ||
            candidate.contentVersion !== request.contentVersion ||
            candidate.locale !== request.locale ||
            ids.has(candidate.factId)) {
            throw new BedrockAdapterError('INVALID_CANDIDATE_SCOPE', 'Candidates must be unique, approved, and match the exact exhibit scope');
        }
        ids.add(candidate.factId);
    }
    return candidates;
}
/** Treats all model output as untrusted and permits labels plus allowlisted IDs only. */
export class BedrockRerankingAdapter {
    client;
    metrics;
    constructor(client, metrics) {
        this.client = client;
        this.metrics = metrics;
    }
    async rerank(request) {
        const candidates = validateCandidates(request);
        let rawOutput;
        try {
            rawOutput = await this.client.invokeStructured({
                normalizedQuestion: request.normalizedQuestion,
                candidates: candidates.map((candidate) => ({
                    candidateId: candidate.factId,
                    topics: candidate.topics,
                    intents: candidate.intents,
                })),
            });
        }
        catch (error) {
            this.metrics?.record({
                suppliedCandidateCount: candidates.length,
                selectedCandidateCount: 0,
                valid: false,
            });
            throw error;
        }
        const parsed = BedrockRerankOutputSchema.safeParse(rawOutput);
        if (!parsed.success) {
            this.metrics?.record({
                suppliedCandidateCount: candidates.length,
                selectedCandidateCount: 0,
                valid: false,
            });
            throw new BedrockAdapterError('INVALID_MODEL_OUTPUT', 'Bedrock returned output outside the structured label/ID contract');
        }
        const allowedIds = new Set(candidates.map((candidate) => candidate.factId));
        if (parsed.data.candidateIds.some((candidateId) => !allowedIds.has(candidateId))) {
            this.metrics?.record({
                safetyLabel: parsed.data.safetyLabel,
                intentLabel: parsed.data.intentLabel,
                suppliedCandidateCount: candidates.length,
                selectedCandidateCount: 0,
                valid: false,
            });
            throw new BedrockAdapterError('CANDIDATE_NOT_ALLOWED', 'Bedrock selected a candidate outside the supplied exhibit-scoped set');
        }
        this.metrics?.record({
            safetyLabel: parsed.data.safetyLabel,
            intentLabel: parsed.data.intentLabel,
            suppliedCandidateCount: candidates.length,
            selectedCandidateCount: parsed.data.candidateIds.length,
            valid: true,
        });
        return Object.freeze({
            ...parsed.data,
            candidateIds: [...parsed.data.candidateIds],
        });
    }
}
//# sourceMappingURL=bedrock-adapter.js.map