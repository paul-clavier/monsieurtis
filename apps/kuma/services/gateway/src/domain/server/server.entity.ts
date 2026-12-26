/**
 * A Kuma server that its user linked to their MonsieurTis account. Webhooks and
 * routines are only for those: nothing is called for the others.
 */
export interface Server {
    /** At Modal: see `KumaServer`. */
    name: string;
    /** `null` once they signed out. */
    userId: string | null;
}
