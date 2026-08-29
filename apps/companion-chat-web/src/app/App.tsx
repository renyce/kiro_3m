import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import {
  CompanionChatClientEventEmitter,
  CompanionChatOfflineStorage,
  PROFILE_DISCLOSURE_SIGNALS,
  SYNTHETIC_PILOT_CONTENT_VERSION,
  SYNTHETIC_PILOT_FIXTURE_NOTICE,
  type ExhibitContentBundle,
} from '@wildlife-whisper/contracts/browser';
import {
  SYNTHETIC_REVEAL_LINES,
  SYNTHETIC_TRAIT_MODEL,
  evaluateSpiritAnimal,
  type SpiritAnimalEvaluation,
} from '@wildlife-whisper/trait-engine';

import { EXHIBITS, exhibitByCode, presentationFor } from '../data/exhibits.js';
import {
  createPrototypeSession,
  loadPrototypeSession,
  savePrototypeSession,
  withAnswer,
  withConsent,
  withVisitedExhibit,
  type PrototypeSessionState,
} from '../shared/prototype-state.js';

interface Route {
  readonly page: 'home' | 'consent' | 'exhibits' | 'exhibit' | 'result';
  readonly code?: string;
}

function currentRoute(): Route {
  const path = window.location.hash.replace(/^#\/?/u, '').split('/').filter(Boolean);
  if (path[0] === 'consent') return { page: 'consent' };
  if (path[0] === 'exhibits') return { page: 'exhibits' };
  if (path[0] === 'exhibit' && path[1] !== undefined) return { page: 'exhibit', code: path[1] };
  if (path[0] === 'result') return { page: 'result' };
  return { page: 'home' };
}

function useRoute(): Route {
  const [route, setRoute] = useState(currentRoute);
  useEffect(() => {
    const update = () => setRoute(currentRoute());
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);
  return route;
}

function go(path: string): void {
  window.location.hash = path;
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function PageShell(props: {
  readonly state: PrototypeSessionState;
  readonly status: string;
  readonly onReset: () => void;
  readonly children: ReactNode;
}) {
  const answered = Object.keys(props.state.answers).length;
  return (
    <div className="site-shell">
      <header className="site-header">
        <a className="brand" href="#/" aria-label="Wildlife Whisper home">
          <span className="brand-mark" aria-hidden="true">W</span>
          <span>Wildlife Whisper</span>
        </a>
        <nav aria-label="Main navigation">
          <a href="#/exhibits">Exhibits</a>
          <a href="#/result">My match</a>
          <a href="#/consent">Privacy</a>
        </nav>
        <div className="header-progress" aria-label={`${answered} of ${EXHIBITS.length} questions answered`}>
          <span>{answered}/{EXHIBITS.length}</span>
          <span className="header-progress-label">trail</span>
        </div>
      </header>
      <div className="prototype-ribbon">
        <span aria-hidden="true">✦</span> Fictional local prototype — no real park or animal claims
      </div>
      {props.children}
      <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">{props.status}</p>
      <footer>
        <div>
          <strong>Wildlife Whisper</strong>
          <p>A playful, private, non-scientific wildlife connection.</p>
        </div>
        <div className="footer-actions">
          <button className="text-button" type="button" onClick={props.onReset}>Reset my local trail</button>
          <span>{SYNTHETIC_PILOT_FIXTURE_NOTICE}</span>
        </div>
      </footer>
    </div>
  );
}

function HomePage(props: { readonly state: PrototypeSessionState }) {
  const answered = Object.keys(props.state.answers).length;
  return (
    <main>
      <section className="hero">
        <div className="hero-copy">
          <p className="eyebrow">Your wildlife trail starts here</p>
          <h1>Meet the wild.<br /><em>Discover your nature.</em></h1>
          <p className="hero-lede">
            Explore ten fictional animal exhibits, answer one thoughtful question at each stop,
            and unlock a playful Spirit Animal match shaped only by the choices you make.
          </p>
          <div className="button-row">
            <button className="primary-button" type="button" onClick={() => go(
              props.state.consent === 'GRANTED' ? '/exhibits' : '/consent')}
            >
              {answered > 0 ? 'Continue my trail' : 'Begin the experience'}
              <span aria-hidden="true">→</span>
            </button>
            <a className="secondary-button" href="#/exhibits">Browse exhibits</a>
          </div>
          <p className="privacy-note"><span aria-hidden="true">●</span> Your choices stay in this browser and expire after 48 hours.</p>
        </div>
        <div className="hero-visual" aria-label="A collage of fictional wildlife habitats">
          <div className="sun-orbit"><span>✦</span></div>
          <span className="animal animal-one" aria-hidden="true">🦉</span>
          <span className="animal animal-two" aria-hidden="true">🦦</span>
          <span className="animal animal-three" aria-hidden="true">🦊</span>
          <span className="animal animal-four" aria-hidden="true">🦌</span>
          <div className="hero-badge"><strong>10</strong><span>exhibits<br />to explore</span></div>
        </div>
      </section>
      <section className="how-it-works" aria-labelledby="how-heading">
        <p className="eyebrow">A trail made for you</p>
        <h2 id="how-heading">How your match unfolds</h2>
        <div className="steps-grid">
          <article><span>01</span><div className="step-icon" aria-hidden="true">⌖</div><h3>Explore</h3><p>Visit fictional habitats and learn one approved demo fact about each animal.</p></article>
          <article><span>02</span><div className="step-icon" aria-hidden="true">◇</div><h3>Choose</h3><p>Answer a gentle either-or question. There are no right or wrong answers.</p></article>
          <article><span>03</span><div className="step-icon" aria-hidden="true">✦</div><h3>Connect</h3><p>After enough stops, see a deterministic wildlife connection; finish all ten for the full match.</p></article>
        </div>
      </section>
    </main>
  );
}

const signalCopy: Readonly<Record<(typeof PROFILE_DISCLOSURE_SIGNALS)[number], string>> = {
  BEHAVIORAL_ANSWERS: 'The exhibit answers you deliberately choose',
  EXHIBITS_VISITED: 'Which fictional exhibits you visit in this trail',
  APP_ACTIVE_EXHIBIT_TIME: 'Approximate active exhibit time (not collected by this local prototype)',
  FOLLOW_UP_COUNTS: 'Accepted follow-up counts (not collected by this local prototype)',
};

function ConsentPage(props: {
  readonly state: PrototypeSessionState;
  readonly onDecision: (decision: 'GRANTED' | 'DECLINED') => void;
}) {
  return (
    <main className="narrow-page">
      <section className="consent-card">
        <div className="consent-icon" aria-hidden="true">◎</div>
        <p className="eyebrow">Your privacy, your choice</p>
        <h1>Build a private wildlife profile?</h1>
        <p className="large-copy">
          To create your playful match, this local demo needs permission to remember a few signals for this 48-hour browser session.
        </p>
        <ul className="signal-list">
          {PROFILE_DISCLOSURE_SIGNALS.map((signal) => (
            <li key={signal}><span aria-hidden="true">✓</span>{signalCopy[signal]}</li>
          ))}
        </ul>
        <div className="privacy-plain-language">
          <strong>What this does not do</strong>
          <p>It does not infer age, intelligence, diagnosis, identity, or protected characteristics. It does not send your answers to an AI model or a server.</p>
        </div>
        <div className="consent-actions">
          <button className="primary-button" type="button" onClick={() => props.onDecision('GRANTED')}>
            Yes, build my private trail <span aria-hidden="true">→</span>
          </button>
          <button className="secondary-button" type="button" onClick={() => props.onDecision('DECLINED')}>
            No thanks — browse facts only
          </button>
        </div>
        {props.state.consent !== 'UNDECIDED' && (
          <p className="current-choice">Current choice: <strong>{props.state.consent === 'GRANTED' ? 'Private trail enabled' : 'Facts-only browsing'}</strong></p>
        )}
      </section>
    </main>
  );
}

function ProgressStrip(props: { readonly state: PrototypeSessionState }) {
  const answered = Object.keys(props.state.answers).length;
  const percentage = Math.round((answered / EXHIBITS.length) * 100);
  return (
    <div className="progress-strip">
      <div><strong>{answered} of {EXHIBITS.length}</strong><span>questions answered</span></div>
      <div className="progress-track" role="progressbar" aria-valuemin={0} aria-valuemax={EXHIBITS.length} aria-valuenow={answered}>
        <span style={{ width: `${percentage}%` }} />
      </div>
      <a href="#/result">View match progress <span aria-hidden="true">→</span></a>
    </div>
  );
}

function ExhibitsPage(props: { readonly state: PrototypeSessionState }) {
  return (
    <main>
      <section className="page-heading">
        <p className="eyebrow">The discovery trail</p>
        <h1>Ten habitats. Ten questions.<br /><em>One connection.</em></h1>
        <p>Visit in any order. Your current answer is saved privately on this device when profiling is enabled.</p>
      </section>
      <ProgressStrip state={props.state} />
      {props.state.consent !== 'GRANTED' && (
        <div className="inline-notice">
          <span aria-hidden="true">i</span>
          <p><strong>You are browsing facts only.</strong> Questions and match progress require your permission.</p>
          <a href="#/consent">Review privacy choice</a>
        </div>
      )}
      <section className="exhibit-grid" aria-label="Fictional exhibits">
        {EXHIBITS.map((exhibit, index) => {
          const presentation = presentationFor(exhibit.exhibitId);
          const answered = props.state.answers[exhibit.exhibitId] !== undefined;
          const visited = props.state.visitedExhibitIds.includes(exhibit.exhibitId);
          return (
            <article
              className={`exhibit-card${answered ? ' completed' : ''}`}
              key={exhibit.exhibitId}
              style={{ '--accent': presentation.accent } as CSSProperties}
            >
              <div className="card-art">
                <span className="card-number">{String(index + 1).padStart(2, '0')}</span>
                <span className="card-emoji" aria-hidden="true">{presentation.emoji}</span>
                {answered && <span className="complete-mark" aria-label="Question answered">✓</span>}
              </div>
              <div className="card-body">
                <p className="habitat-label">{presentation.habitat}</p>
                <h2>{exhibit.commonName.text}</h2>
                <p>{presentation.shortDescription}</p>
                <a href={`#/exhibit/${exhibit.opaqueExhibitCode}`}>
                  {answered ? 'Revisit my answer' : visited ? 'Continue this stop' : 'Enter the exhibit'} <span aria-hidden="true">→</span>
                </a>
              </div>
            </article>
          );
        })}
      </section>
    </main>
  );
}

function ExhibitPage(props: {
  readonly exhibit: ExhibitContentBundle;
  readonly state: PrototypeSessionState;
  readonly onVisit: (exhibit: ExhibitContentBundle) => void;
  readonly onAnswer: (exhibit: ExhibitContentBundle, optionId: string) => void;
}) {
  const presentation = presentationFor(props.exhibit.exhibitId);
  const leadFact = props.exhibit.facts.find((fact) => fact.factId === props.exhibit.leadFactId);
  const answer = props.state.answers[props.exhibit.exhibitId];
  const index = EXHIBITS.findIndex((candidate) => candidate.exhibitId === props.exhibit.exhibitId);
  const next = EXHIBITS[(index + 1) % EXHIBITS.length]!;

  useEffect(() => {
    props.onVisit(props.exhibit);
  }, [props.exhibit.exhibitId]);

  return (
    <main className="exhibit-page" style={{ '--accent': presentation.accent } as CSSProperties}>
      <a className="back-link" href="#/exhibits"><span aria-hidden="true">←</span> All exhibits</a>
      <section className="exhibit-hero">
        <div className="exhibit-portrait">
          <span className="portrait-ring" />
          <span className="portrait-emoji" aria-hidden="true">{presentation.emoji}</span>
          <span className="portrait-index">Stop {index + 1} of {EXHIBITS.length}</span>
        </div>
        <div>
          <p className="habitat-label">{presentation.habitat}</p>
          <h1>{props.exhibit.commonName.text}</h1>
          <p className="exhibit-intro">{presentation.shortDescription}</p>
          <div className="fact-panel">
            <span aria-hidden="true">✦</span>
            <div><strong>Field note</strong><p>{leadFact?.variants.general.text ?? 'Verified demo content is unavailable.'}</p></div>
          </div>
        </div>
      </section>

      {props.state.consent === 'GRANTED' ? (
        <section className="question-panel" aria-labelledby="question-heading">
          <div className="question-count">Question {index + 1}</div>
          <p className="eyebrow">A little about you</p>
          <h2 id="question-heading">{props.exhibit.behavioralQuestion.promptGeneral.text}</h2>
          <p className="question-help">Choose the answer that feels most natural. You can change it anytime during this session.</p>
          <fieldset>
            <legend className="sr-only">{props.exhibit.behavioralQuestion.promptGeneral.text}</legend>
            <div className="option-grid">
              {props.exhibit.behavioralQuestion.options.map((option, optionIndex) => (
                <label className={`answer-option${answer?.optionId === option.optionId ? ' selected' : ''}`} key={option.optionId}>
                  <input
                    type="radio"
                    name={props.exhibit.behavioralQuestion.questionId}
                    value={option.optionId}
                    checked={answer?.optionId === option.optionId}
                    onChange={() => props.onAnswer(props.exhibit, option.optionId)}
                  />
                  <span className="option-letter" aria-hidden="true">{String.fromCharCode(65 + optionIndex)}</span>
                  <span>{option.label.text}</span>
                  <span className="option-check" aria-hidden="true">✓</span>
                </label>
              ))}
            </div>
          </fieldset>
          {answer !== undefined && (
            <div className="saved-row" role="status">
              <span>Saved to your private trail</span>
              <button className="primary-button" type="button" onClick={() => go(`/exhibit/${next.opaqueExhibitCode}`)}>
                Next exhibit <span aria-hidden="true">→</span>
              </button>
            </div>
          )}
        </section>
      ) : (
        <section className="question-panel locked-panel">
          <div className="lock-icon" aria-hidden="true">◇</div>
          <h2>Questions are off while browsing facts only</h2>
          <p>You can keep exploring without profiling, or enable the private trail when you are ready.</p>
          <a className="primary-button" href="#/consent">Review privacy choice</a>
        </section>
      )}
    </main>
  );
}

function ResultPage(props: {
  readonly state: PrototypeSessionState;
  readonly evaluation: SpiritAnimalEvaluation;
}) {
  const { projection, progress } = props.evaluation;
  const resultExhibit = projection.animalId === undefined
    ? undefined
    : EXHIBITS.find((exhibit) => exhibit.animalId === projection.animalId);
  const presentation = resultExhibit === undefined ? undefined : presentationFor(resultExhibit.exhibitId);

  if (props.state.consent !== 'GRANTED') {
    return (
      <main className="narrow-page"><section className="result-card locked-result">
        <span className="result-symbol" aria-hidden="true">◇</span>
        <p className="eyebrow">Your match is private</p>
        <h1>Enable your private trail to begin</h1>
        <p>Facts-only browsing does not collect the signals needed for a wildlife connection.</p>
        <a className="primary-button" href="#/consent">Review privacy choice</a>
      </section></main>
    );
  }

  if (projection.resultState === 'IN_PROGRESS' || resultExhibit === undefined || presentation === undefined) {
    return (
      <main className="narrow-page"><section className="result-card progress-result">
        <div className="constellation" aria-hidden="true"><span>✦</span><span>·</span><span>✦</span></div>
        <p className="eyebrow">Your trail is taking shape</p>
        <h1>A little more exploring will reveal your first connection.</h1>
        <p>Visit at least three animals and answer enough questions to cover two themes. Answer all ten exhibit questions to complete the intended full-match trail.</p>
        <div className="result-stats">
          <div><strong>{progress.visitedAnimals}</strong><span>animals visited</span></div>
          <div><strong>{progress.currentAnswers}</strong><span>questions answered</span></div>
          <div><strong>{progress.coveredDimensions}</strong><span>themes covered</span></div>
        </div>
        <a className="primary-button" href="#/exhibits">Continue exploring <span aria-hidden="true">→</span></a>
      </section></main>
    );
  }

  const definitive = projection.resultState === 'DEFINITIVE';
  return (
    <main className="result-page" style={{ '--accent': presentation.accent } as CSSProperties}>
      <section className="result-reveal">
        <div className="result-animal-art">
          <span className="result-halo" />
          <span className="result-emoji" aria-hidden="true">{presentation.emoji}</span>
        </div>
        <div className="result-copy">
          <p className="eyebrow">{definitive ? 'Your completed trail reveals' : 'Your preliminary connection'}</p>
          <h1>{definitive ? 'Your Spirit Animal match is the' : 'Right now, you connect with the'}<br /><em>{resultExhibit.commonName.text}</em></h1>
          <p className="result-disclaimer">
            {definitive
              ? 'A playful match based only on your choices during this fictional visit — not a diagnosis, destiny, or scientific assessment.'
              : 'This is an early, playful connection—not a Spirit Animal determination. Complete all ten exhibits to strengthen your match.'}
          </p>
          <div className="reveal-lines">
            {projection.revealLineIds.map((lineId) => (
              <p key={lineId}><span aria-hidden="true">✦</span>{SYNTHETIC_REVEAL_LINES[lineId] ?? 'Your choices show a thoughtful connection to this animal.'}</p>
            ))}
          </div>
          <div className="button-row">
            {!definitive && <a className="primary-button" href="#/exhibits">Strengthen my match <span aria-hidden="true">→</span></a>}
            <a className="secondary-button" href={`#/exhibit/${resultExhibit.opaqueExhibitCode}`}>Revisit this animal</a>
          </div>
        </div>
      </section>
    </main>
  );
}

function NotFoundExhibit() {
  return <main className="narrow-page"><section className="result-card"><h1>Exhibit not found</h1><p>This code is not part of the active fictional trail.</p><a className="primary-button" href="#/exhibits">See all exhibits</a></section></main>;
}

export function App() {
  const route = useRoute();
  const [state, setState] = useState(loadPrototypeSession);
  const [status, setStatus] = useState('');
  const stateRef = useRef(state);
  const storageRef = useRef<CompanionChatOfflineStorage | undefined>(undefined);

  const storage = useMemo(() => {
    try {
      return new CompanionChatOfflineStorage();
    } catch {
      return undefined;
    }
  }, []);
  storageRef.current = storage;

  const commit = useCallback((next: PrototypeSessionState) => {
    stateRef.current = next;
    setState(next);
    savePrototypeSession(next);
  }, []);

  const emitter = useCallback(() => {
    const currentStorage = storageRef.current;
    return currentStorage === undefined ? undefined : new CompanionChatClientEventEmitter({
      sessionId: stateRef.current.sessionId,
      storage: currentStorage,
    });
  }, []);

  const decideConsent = useCallback((decision: 'GRANTED' | 'DECLINED') => {
    const previous = stateRef.current;
    if (decision === 'DECLINED') void storageRef.current?.clearSession(previous.sessionId);
    const next = withConsent(previous, decision);
    commit(next);
    setStatus(decision === 'GRANTED' ? 'Private trail enabled.' : 'Profiling declined. Existing local profile signals were cleared.');
    go('/exhibits');
  }, [commit]);

  const visit = useCallback((exhibit: ExhibitContentBundle) => {
    const current = stateRef.current;
    if (current.consent !== 'GRANTED' || current.visitedExhibitIds.includes(exhibit.exhibitId)) return;
    const next = withVisitedExhibit(current, exhibit.exhibitId);
    commit(next);
    void emitter()?.emitExhibitOpened(exhibit).catch(() => {
      setStatus('The visit is saved in local session storage, but IndexedDB was unavailable.');
    });
  }, [commit, emitter]);

  const answer = useCallback((exhibit: ExhibitContentBundle, optionId: string) => {
    const current = stateRef.current;
    if (current.consent !== 'GRANTED') return;
    const next = withAnswer(current, exhibit.exhibitId, {
      questionId: exhibit.behavioralQuestion.questionId,
      optionId,
    });
    commit(next);
    setStatus('Answer saved to your private trail.');
    void emitter()?.emitBehaviorAnswerSet(exhibit, optionId).catch(() => {
      setStatus('The answer is saved in local session storage, but IndexedDB was unavailable.');
    });
  }, [commit, emitter]);

  const reset = useCallback(() => {
    const previous = stateRef.current;
    void storageRef.current?.clearSession(previous.sessionId);
    const next = createPrototypeSession();
    commit(next);
    setStatus('Your local trail was reset.');
    go('/');
  }, [commit]);

  const evaluation = useMemo(() => {
    const visitedAnimals = state.visitedExhibitIds.flatMap((exhibitId) => {
      const exhibit = EXHIBITS.find((candidate) => candidate.exhibitId === exhibitId);
      return exhibit === undefined ? [] : [{ exhibitId, animalId: exhibit.animalId }];
    });
    const answers = Object.entries(state.answers).map(([exhibitId, storedAnswer]) => ({
      exhibitId,
      questionId: storedAnswer.questionId,
      optionId: storedAnswer.optionId,
    }));
    return evaluateSpiritAnimal({
      sessionId: state.sessionId,
      contentVersion: SYNTHETIC_PILOT_CONTENT_VERSION,
      expiresAt: state.expiresAt,
      consentGranted: state.consent === 'GRANTED',
      visitedAnimals,
      answers,
      model: SYNTHETIC_TRAIT_MODEL,
    });
  }, [state]);

  let page: ReactNode;
  if (route.page === 'home') page = <HomePage state={state} />;
  else if (route.page === 'consent') page = <ConsentPage state={state} onDecision={decideConsent} />;
  else if (route.page === 'exhibits') page = <ExhibitsPage state={state} />;
  else if (route.page === 'result') page = <ResultPage state={state} evaluation={evaluation} />;
  else {
    const exhibit = exhibitByCode(route.code ?? '');
    page = exhibit === undefined
      ? <NotFoundExhibit />
      : <ExhibitPage exhibit={exhibit} state={state} onVisit={visit} onAnswer={answer} />;
  }

  return <PageShell state={state} status={status} onReset={reset}>{page}</PageShell>;
}
