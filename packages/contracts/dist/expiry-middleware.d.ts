import { AnonymousSessionService, type AnonymousSession } from './session.js';
export type AuthorizedStateOperation<T> = (session: AnonymousSession) => Promise<T> | T;
/**
 * Shared API guard. A row awaiting physical TTL cleanup never grants access.
 * Reads and mutation results are reauthorized before data can leave the API;
 * mutation repositories must additionally enforce the immutable expiry in the
 * same conditional write that commits state.
 */
export declare class SessionExpiryMiddleware {
    #private;
    private readonly sessions;
    constructor(sessions: AnonymousSessionService);
    authorize(locator: string): Promise<AnonymousSession>;
    withAuthorizedRead<T>(locator: string, read: AuthorizedStateOperation<T>): Promise<T>;
    withAuthorizedMutation<T>(locator: string, mutate: AuthorizedStateOperation<T>): Promise<T>;
}
//# sourceMappingURL=expiry-middleware.d.ts.map