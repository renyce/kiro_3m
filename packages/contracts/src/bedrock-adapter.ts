import { z } from 'zod';

import { ApprovalStatusSchema, ContentLocaleSchema } from './companion-chat.js';
import {
  ContentVersionSchema,
  ImmutableContentRecordIdSchema,
} from './content-versioning.js';

export const BedrockSafetyLabelSchema = z.enum([
  'SAFE',
  'UNSAFE',
  'OUT_OF_SCOPE',
  'IMMEDIATE_PARK_SAFETY',
  'SENSITIVE_GENERAL',
  'SENSITIVE_DEEP',
]);
export type BedrockSafetyLabel = z.infer<typeof BedrockSafetyLabelSchema>;

export const BedrockIntentLabelSchema = z.enum([
  'ANIMAL_FACT',
  'PARK_SAFETY',
  'PROHIBITED_INTERACTION',
  'SENSITIVE_TOPIC',
  'UNKNOWN',
]);
export type BedrockIntentLabel = z.infer<typeof BedrockIntentLabelSchema>;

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
    if (
      !['SAFE', 'SENSITIVE_GENERAL', 'SENSITIVE_DEEP'].includes(
        output.safetyLabel,
      ) &&
      output.candidateIds.length > 0
    ) {
      context.addIssue({
        code: 'custom',
        path: ['candidateIds'],
        message: 'Unsafe or out-of-scope results must not select factual candidates',
      });
    }
  });
export type BedrockRerankOutput = z.infer<typeof BedrockRerankOutputSchema>;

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

export type BedrockAdapterIssue =
  | 'INVALID_CANDIDATE_SCOPE'
  | 'INVALID_MODEL_OUTPUT'
  | 'CANDIDATE_NOT_ALLOWED';

export class BedrockAdapterError extends Error {
  constructor(readonly issue: BedrockAdapterIssue, message: string) {
    super(message);
    this.name = 'BedrockAdapterError';
  }
}

function validateCandidates(request: BedrockRerankRequest): readonly BedrockCandidate[] {
  const candidates = request.candidates.map((candidate) => BedrockCandidateSchema.parse(candidate));
  const ids = new Set<string>();
  for (const candidate of candidates) {
    if (
      candidate.status !== 'APPROVED' ||
      candidate.exhibitId !== request.exhibitId ||
      candidate.contentVersion !== request.contentVersion ||
      candidate.locale !== request.locale ||
      ids.has(candidate.factId)
    ) {
      throw new BedrockAdapterError(
        'INVALID_CANDIDATE_SCOPE',
        'Candidates must be unique, approved, and match the exact exhibit scope',
      );
    }
    ids.add(candidate.factId);
  }
  return candidates;
}

/** Treats all model output as untrusted and permits labels plus allowlisted IDs only. */
export class BedrockRerankingAdapter {
  constructor(
    private readonly client: BedrockStructuredClient,
    private readonly metrics?: BedrockAdapterMetrics,
  ) {}

  async rerank(request: BedrockRerankRequest): Promise<BedrockRerankOutput> {
    const candidates = validateCandidates(request);
    let rawOutput: unknown;
    try {
      rawOutput = await this.client.invokeStructured({
        normalizedQuestion: request.normalizedQuestion,
        candidates: candidates.map((candidate) => ({
          candidateId: candidate.factId,
          topics: candidate.topics,
          intents: candidate.intents,
        })),
      });
    } catch (error) {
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
      throw new BedrockAdapterError(
        'INVALID_MODEL_OUTPUT',
        'Bedrock returned output outside the structured label/ID contract',
      );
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
      throw new BedrockAdapterError(
        'CANDIDATE_NOT_ALLOWED',
        'Bedrock selected a candidate outside the supplied exhibit-scoped set',
      );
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
