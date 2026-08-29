import {
  AnonymousSessionService,
  SessionExpiredError,
  type AnonymousSession,
} from './session.js';

export type AuthorizedStateOperation<T> = (
  session: AnonymousSession,
) => Promise<T> | T;

/**
 * Shared API guard. A row awaiting physical TTL cleanup never grants access.
 * Reads and mutation results are reauthorized before data can leave the API;
 * mutation repositories must additionally enforce the immutable expiry in the
 * same conditional write that commits state.
 */
export class SessionExpiryMiddleware {
  constructor(private readonly sessions: AnonymousSessionService) {}

  async authorize(locator: string): Promise<AnonymousSession> {
    return this.sessions.requireActive(locator);
  }

  async withAuthorizedRead<T>(
    locator: string,
    read: AuthorizedStateOperation<T>,
  ): Promise<T> {
    const session = await this.authorize(locator);
    const result = await read(session);
    await this.#authorizeSame(locator, session);
    return result;
  }

  async withAuthorizedMutation<T>(
    locator: string,
    mutate: AuthorizedStateOperation<T>,
  ): Promise<T> {
    const session = await this.authorize(locator);
    const result = await mutate(session);
    await this.#authorizeSame(locator, session);
    return result;
  }

  async #authorizeSame(locator: string, expected: AnonymousSession): Promise<void> {
    const current = await this.authorize(locator);
    if (
      current.sessionId !== expected.sessionId ||
      current.expiresAt !== expected.expiresAt
    ) {
      throw new SessionExpiredError();
    }
  }
}
