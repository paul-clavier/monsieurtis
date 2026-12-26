/** What the browser keeps while its user is away signing in. */
export interface PendingSignIn {
    state: string;
    /** Proves that whoever comes back is the one who left (PKCE). */
    verifier: string;
}

export interface SignInClient {
    start: () => { url: string; pending: PendingSignIn };
    /** Throws unless this is someone who may use Kuma. */
    finish: (code: string, verifier: string) => Promise<void>;
}
