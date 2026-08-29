// Browser-safe public surface for the local Companion Chat experience.
// Keep Node-only operational, publication, OAuth, and observability modules out
// of this entry point so Vite development mode never evaluates them.
export {
  ExhibitContentBundleSchema,
  type ExhibitContentBundle,
  type LocalizedText,
} from './companion-chat.js';
export { CompanionChatOfflineStorage } from './offline-storage.js';
export { CompanionChatClientEventEmitter } from './event-ingestion.js';
export {
  PROFILE_DISCLOSURE_SIGNALS,
  type ProfileConsentState,
} from './consent.js';
export {
  SYNTHETIC_PILOT_CONTENT_VERSION,
  SYNTHETIC_PILOT_FIXTURE_NOTICE,
  SYNTHETIC_PILOT_SCHEMA_VERSION,
  syntheticPilotExhibits,
} from './fixtures/companion-chat-pilot.js';
