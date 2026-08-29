import * as React from 'react';
import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
  type ReactElement,
  type RefObject,
} from 'react';

import { CompanionChatAccessibilityStyles } from './companion-chat-accessibility.js';
import {
  ChatWrapperBundleSchema,
  ExhibitContentBundleSchema,
  type ChatWrapperBundle,
  type CuratedChatResponse,
  type DepthMode,
  type ExhibitContentBundle,
} from './companion-chat.js';
import type { CompanionChatExpiryController } from './companion-chat-lifecycle.js';
import {
  CompanionChatStatusRegion,
  blocksChatInput,
  type CompanionChatUiState,
} from './companion-chat-ui-state.js';
import {
  selectApprovedFactVariant,
  selectApprovedQuestionPrompt,
} from './depth-mode.js';

const UI_COPY = Object.freeze({
  learningHeading: { key: 'exhibit.learning.heading', locale: 'en', text: 'Meet this animal' },
  questionHeading: { key: 'exhibit.question.heading', locale: 'en', text: 'Choose what fits you' },
  depthLegend: { key: 'exhibit.depth.legend', locale: 'en', text: 'Choose detail level' },
  depthGeneral: { key: 'exhibit.depth.general', locale: 'en', text: 'General' },
  depthEnthusiast: { key: 'exhibit.depth.enthusiast', locale: 'en', text: 'Enthusiast' },
  chatHeading: { key: 'exhibit.chat.heading', locale: 'en', text: 'Ask about this animal' },
  chatLabel: { key: 'exhibit.chat.questionLabel', locale: 'en', text: 'Your question' },
  chatAction: { key: 'exhibit.chat.submit', locale: 'en', text: 'Ask' },
  unavailableHeading: { key: 'exhibit.unavailable.heading', locale: 'en', text: 'Content unavailable' },
  unavailableBody: {
    key: 'exhibit.unavailable.body',
    locale: 'en',
    text: 'This exhibit’s verified content is not available right now. Please ask nearby park staff.',
  },
  expiredHeading: { key: 'session.expired.heading', locale: 'en', text: 'Session ended' },
  expiredBody: {
    key: 'session.expired.body',
    locale: 'en',
    text: 'This 48-hour guest session has ended. Its chat, profile, and trail are no longer available.',
  },
});

export interface SavedExhibitAnswer {
  readonly questionId: string;
  readonly optionId: string;
}

export interface ExhibitExperienceProps {
  readonly bundle: ExhibitContentBundle;
  readonly wrappers: ChatWrapperBundle;
  readonly savedAnswer?: SavedExhibitAnswer;
  /** @deprecated Prefer chatState so operational outcomes remain explicit. */
  readonly response?: CuratedChatResponse;
  /** Independently selected by the route loader from the trusted service result. */
  readonly expectedResponseWrapperId?: string;
  readonly chatState?: CompanionChatUiState;
  /** Trusted active-session expiry supplied by the route loader. */
  readonly sessionExpiresAt: string;
  readonly now: Date;
  /** Omission always starts in GENERAL; ENTHUSIAST is selected only through the control. */
  readonly depth?: DepthMode;
  readonly onDepthChange?: (depth: DepthMode) => void;
  readonly onAnswer: (input: {
    readonly questionId: string;
    readonly optionId: string;
    readonly traitMappingVersion: string;
  }) => void;
  readonly onAsk: (question: string, depth: DepthMode) => void;
  readonly onRetry?: () => void;
}

function ContentUnavailable(): ReactElement {
  return (
    <>
      <CompanionChatAccessibilityStyles />
      <main className="companion-chat-shell" lang={UI_COPY.unavailableHeading.locale} data-route-state="content-unavailable">
        <h1 tabIndex={-1} data-locale-key={UI_COPY.unavailableHeading.key}>{UI_COPY.unavailableHeading.text}</h1>
        <p className="companion-chat-status" role="status" aria-live="polite" data-locale-key={UI_COPY.unavailableBody.key}>
          {UI_COPY.unavailableBody.text}
        </p>
      </main>
    </>
  );
}

function SessionExpired(props: {
  readonly headingRef?: RefObject<HTMLHeadingElement | null>;
} = {}): ReactElement {
  return (
    <>
      <CompanionChatAccessibilityStyles />
      <main className="companion-chat-shell" lang={UI_COPY.expiredHeading.locale} data-route-state="session-expired">
        <h1 ref={props.headingRef} tabIndex={-1} data-locale-key={UI_COPY.expiredHeading.key}>
          {UI_COPY.expiredHeading.text}
        </h1>
        <p className="companion-chat-status" role="status" aria-live="assertive" aria-atomic="true" data-locale-key={UI_COPY.expiredBody.key}>
          {UI_COPY.expiredBody.text}
        </p>
      </main>
    </>
  );
}

function selectedChatState(props: ExhibitExperienceProps): CompanionChatUiState {
  if (props.chatState !== undefined) return props.chatState;
  if (props.response !== undefined && props.expectedResponseWrapperId !== undefined) {
    return Object.freeze({
      state: 'ANSWER',
      response: props.response,
      expectedWrapperId: props.expectedResponseWrapperId,
    });
  }
  if (props.response !== undefined) return Object.freeze({ state: 'CONTENT_UNAVAILABLE' });
  return Object.freeze({ state: 'IDLE' });
}

/** Renders only approved bundle records and provenance-gated chat responses. */
export function ExhibitExperience(props: ExhibitExperienceProps): ReactElement {
  const [question, setQuestion] = useState('');
  const [localDepth, setLocalDepth] = useState<DepthMode>('GENERAL');
  const depth = props.depth ?? localDepth;
  const chatState = selectedChatState(props);
  const sessionExpiry = Date.parse(props.sessionExpiresAt);
  if (
    !Number.isFinite(sessionExpiry) ||
    props.now.getTime() >= sessionExpiry ||
    chatState.state === 'SESSION_EXPIRED'
  ) {
    return <SessionExpired />;
  }

  const parsedBundle = ExhibitContentBundleSchema.safeParse(props.bundle);
  const parsedWrappers = ChatWrapperBundleSchema.safeParse(props.wrappers);
  if (!parsedBundle.success || !parsedWrappers.success) return <ContentUnavailable />;

  const bundle = parsedBundle.data;
  const wrappers = parsedWrappers.data;
  const leadFact = bundle.facts.find((fact) => fact.factId === bundle.leadFactId);
  const behavioralQuestion = bundle.behavioralQuestion;
  if (
    bundle.status !== 'APPROVED' ||
    bundle.retiredAt !== undefined ||
    leadFact?.status !== 'APPROVED' ||
    behavioralQuestion.status !== 'APPROVED' ||
    behavioralQuestion.learningFactId !== leadFact.factId ||
    bundle.locale !== 'en'
  ) {
    return <ContentUnavailable />;
  }

  const leadDisplay = selectApprovedFactVariant(leadFact, depth).text;
  const promptDisplay = selectApprovedQuestionPrompt(behavioralQuestion, depth);
  const inputBlocked = blocksChatInput(chatState);

  const selectDepth = (selected: DepthMode) => {
    setLocalDepth(selected);
    props.onDepthChange?.(selected);
  };

  const submitQuestion = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (inputBlocked) return;
    const normalized = question.normalize('NFKC').replace(/\s+/gu, ' ').trim();
    if (normalized.length > 0) props.onAsk(normalized, depth);
  };

  return (
    <>
      <CompanionChatAccessibilityStyles />
      <main className="companion-chat-shell" lang={bundle.locale}>
      <header>
        <h1>{bundle.commonName.text}</h1>
      </header>

      <fieldset className="companion-chat-fieldset">
        <legend data-locale-key={UI_COPY.depthLegend.key}>{UI_COPY.depthLegend.text}</legend>
        <button
          className="companion-chat-control"
          type="button"
          aria-pressed={depth === 'GENERAL'}
          data-locale-key={UI_COPY.depthGeneral.key}
          onClick={() => selectDepth('GENERAL')}
        >
          {UI_COPY.depthGeneral.text}
        </button>
        <button
          className="companion-chat-control"
          type="button"
          aria-pressed={depth === 'ENTHUSIAST'}
          data-locale-key={UI_COPY.depthEnthusiast.key}
          onClick={() => selectDepth('ENTHUSIAST')}
        >
          {UI_COPY.depthEnthusiast.text}
        </button>
      </fieldset>

      <section className="companion-chat-section" aria-labelledby="learning-heading">
        <h2 id="learning-heading">{UI_COPY.learningHeading.text}</h2>
        <p data-locale-key={leadDisplay.key}>{leadDisplay.text}</p>
      </section>

      <section className="companion-chat-section" aria-labelledby="behavior-question-heading">
        <h2 id="behavior-question-heading">{UI_COPY.questionHeading.text}</h2>
        <fieldset className="companion-chat-fieldset">
          <legend data-locale-key={promptDisplay.key}>{promptDisplay.text}</legend>
          {behavioralQuestion.options.map((option) => (
            <label className="companion-chat-option" key={option.optionId}>
              <input
                className="companion-chat-radio"
                type="radio"
                name={behavioralQuestion.questionId}
                value={option.optionId}
                checked={props.savedAnswer?.questionId === behavioralQuestion.questionId && props.savedAnswer.optionId === option.optionId}
                onChange={() => props.onAnswer({
                  questionId: behavioralQuestion.questionId,
                  optionId: option.optionId,
                  traitMappingVersion: behavioralQuestion.traitMappingVersion,
                })}
              />
              <span data-locale-key={option.label.key}>{option.label.text}</span>
            </label>
          ))}
        </fieldset>
      </section>

      <section className="companion-chat-section" aria-labelledby="chat-heading">
        <h2 id="chat-heading">{UI_COPY.chatHeading.text}</h2>
        <form className="companion-chat-form" onSubmit={submitQuestion}>
          <label htmlFor="companion-chat-question">{UI_COPY.chatLabel.text}</label>
          <textarea
            className="companion-chat-textarea"
            id="companion-chat-question"
            name="question"
            aria-describedby="companion-chat-status"
            maxLength={500}
            value={question}
            disabled={inputBlocked}
            onChange={(event) => setQuestion(event.currentTarget.value)}
          />
          <button className="companion-chat-control" type="submit" disabled={inputBlocked}>{UI_COPY.chatAction.text}</button>
        </form>
        <CompanionChatStatusRegion
          state={chatState}
          bundle={bundle}
          wrappers={wrappers}
          expectedExpiresAt={props.sessionExpiresAt}
          {...(props.onRetry === undefined ? {} : { onRetry: props.onRetry })}
        />
      </section>
      </main>
    </>
  );
}

export interface ExpiringExhibitExperienceProps extends ExhibitExperienceProps {
  readonly expiryController: CompanionChatExpiryController;
}

/** Mounted route composition that transitions and starts cleanup at the cutoff. */
export function ExpiringExhibitExperience(
  props: ExpiringExhibitExperienceProps,
): ReactElement {
  const { expiryController, ...experienceProps } = props;
  const expiryState = useSyncExternalStore(
    expiryController.subscribe,
    expiryController.getSnapshot,
    expiryController.getSnapshot,
  );
  const expiredHeadingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => expiryController.start(), [expiryController]);
  useEffect(() => {
    if (expiryState === 'EXPIRED') expiredHeadingRef.current?.focus();
  }, [expiryState]);

  if (expiryState === 'EXPIRED') {
    return <SessionExpired headingRef={expiredHeadingRef} />;
  }
  return <ExhibitExperience {...experienceProps} />;
}
