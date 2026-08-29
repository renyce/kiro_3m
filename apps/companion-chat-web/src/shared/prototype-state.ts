import type { ProfileConsentState } from '@wildlife-whisper/contracts/browser';

const STORAGE_KEY = 'wildlife-whisper.prototype-session.v1';
const SESSION_LIFETIME_MILLISECONDS = 48 * 60 * 60 * 1_000;

export interface StoredAnswer {
  readonly questionId: string;
  readonly optionId: string;
}

export interface PrototypeSessionState {
  readonly sessionId: string;
  readonly createdAt: string;
  readonly expiresAt: string;
  readonly consent: ProfileConsentState;
  readonly visitedExhibitIds: readonly string[];
  readonly answers: Readonly<Record<string, StoredAnswer>>;
}

export function createPrototypeSession(now = new Date()): PrototypeSessionState {
  return {
    sessionId: globalThis.crypto.randomUUID(),
    createdAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + SESSION_LIFETIME_MILLISECONDS).toISOString(),
    consent: 'UNDECIDED',
    visitedExhibitIds: [],
    answers: {},
  };
}

function isStoredAnswer(value: unknown): value is StoredAnswer {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Partial<StoredAnswer>;
  return typeof candidate.questionId === 'string' && typeof candidate.optionId === 'string';
}

function isStoredState(value: unknown): value is PrototypeSessionState {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Partial<PrototypeSessionState>;
  const createdAt = Date.parse(candidate.createdAt ?? '');
  const expiresAt = Date.parse(candidate.expiresAt ?? '');
  return typeof candidate.sessionId === 'string' && candidate.sessionId.length > 0 &&
    Number.isFinite(createdAt) && Number.isFinite(expiresAt) && expiresAt > createdAt &&
    ['UNDECIDED', 'GRANTED', 'DECLINED'].includes(candidate.consent ?? '') &&
    Array.isArray(candidate.visitedExhibitIds) &&
    candidate.visitedExhibitIds.every((exhibitId) => typeof exhibitId === 'string') &&
    typeof candidate.answers === 'object' && candidate.answers !== null &&
    Object.values(candidate.answers).every(isStoredAnswer);
}

export function loadPrototypeSession(now = new Date()): PrototypeSessionState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) return createPrototypeSession(now);
    const parsed: unknown = JSON.parse(raw);
    if (!isStoredState(parsed) || Date.parse(parsed.expiresAt) <= now.getTime()) {
      localStorage.removeItem(STORAGE_KEY);
      return createPrototypeSession(now);
    }
    return parsed;
  } catch {
    return createPrototypeSession(now);
  }
}

export function savePrototypeSession(state: PrototypeSessionState): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

export function withConsent(
  state: PrototypeSessionState,
  consent: 'GRANTED' | 'DECLINED',
): PrototypeSessionState {
  return consent === 'DECLINED'
    ? { ...state, consent, visitedExhibitIds: [], answers: {} }
    : { ...state, consent };
}

export function withVisitedExhibit(
  state: PrototypeSessionState,
  exhibitId: string,
): PrototypeSessionState {
  if (state.visitedExhibitIds.includes(exhibitId)) return state;
  return { ...state, visitedExhibitIds: [...state.visitedExhibitIds, exhibitId] };
}

export function withAnswer(
  state: PrototypeSessionState,
  exhibitId: string,
  answer: StoredAnswer,
): PrototypeSessionState {
  return {
    ...withVisitedExhibit(state, exhibitId),
    answers: { ...state.answers, [exhibitId]: answer },
  };
}
