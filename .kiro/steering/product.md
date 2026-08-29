# Wildlife Whisper Product Direction

Wildlife Whisper is a mobile-first, no-download React web companion for a pilot wildlife-park zone of approximately 15–20 exhibits. A map QR starts a 48-hour session; each exhibit QR opens that exhibit directly. One browser storage context on one phone represents one active guest profile; the product reuses that profile without device fingerprinting.

## MVP journey

1. Enter as a guest or, subject to Meta eligibility and app approval, with Instagram.
2. Read a plain-language disclosure before profiling begins: behavioral-question answers, exhibit visits, approximate time spent, and follow-up-question counts shape the result.
3. Scan exhibit QR codes, learn one park-verified fact, ask free-form text questions, and answer one short behavior question per animal.
4. Build a Memory Trail with one badge and captured fact for each visited exhibit.
5. After at least 10 distinct animal exhibits and enough usable trait evidence, reveal a visited animal as the guest's Spirit Animal.
6. Render the result as an Instagram Story-sized or photobooth-style image that the guest downloads or shares through the device share sheet.

## Product boundaries

- No Spirit Guide character and no voice input, narration, or text-to-speech in MVP.
- The Spirit Animal is always selected from animals the guest visited in the pilot zone.
- English only in MVP, while content records and UI keys remain locale-ready.
- Guest access is first-class and must not be degraded to promote social login.
- No app-store download is required. PWA caching may be used without presenting installation as required.
- Session content stops being accessible exactly 48 hours after session creation. Storage deletion may be asynchronous, but expired data must never be returned.
- A guest below the reveal threshold receives a clearly labeled preliminary connection and an invitation to visit more animals; never fabricate certainty.

## Success measures

Track aggregate, non-identifying measures only after the 48-hour session boundary: entry-to-first-exhibit conversion, distinct exhibits visited, behavioral-question completion, Q&A success/fallback rate, reveal eligibility, share-card generation, offline queue recovery, latency, and error rate. Never retain raw answers or reconstructable profiles in long-lived analytics.