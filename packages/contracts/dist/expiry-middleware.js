import { AnonymousSessionService, SessionExpiredError, } from './session.js';
/**
 * Shared API guard. A row awaiting physical TTL cleanup never grants access.
 * Reads and mutation results are reauthorized before data can leave the API;
 * mutation repositories must additionally enforce the immutable expiry in the
 * same conditional write that commits state.
 */
export class SessionExpiryMiddleware {
    sessions;
    constructor(sessions) {
        this.sessions = sessions;
    }
    async authorize(locator) {
        return this.sessions.requireActive(locator);
    }
    async withAuthorizedRead(locator, read) {
        const session = await this.authorize(locator);
        const result = await read(session);
        await this.#authorizeSame(locator, session);
        return result;
    }
    async withAuthorizedMutation(locator, mutate) {
        const session = await this.authorize(locator);
        const result = await mutate(session);
        await this.#authorizeSame(locator, session);
        return result;
    }
    async #authorizeSame(locator, expected) {
        const current = await this.authorize(locator);
        if (current.sessionId !== expected.sessionId ||
            current.expiresAt !== expected.expiresAt) {
            throw new SessionExpiredError();
        }
    }
}
//# sourceMappingURL=expiry-middleware.js.map