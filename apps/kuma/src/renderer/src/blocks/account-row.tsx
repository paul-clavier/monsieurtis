import { act } from "#/api";
import type { Provider } from "#shared/models";
import { PROVIDER_NAMES } from "#shared/models";
import type { Account } from "#shared/types";
import { Button } from "@monsieurtis/ui/components/button";
import type { ReactNode } from "react";
import { Row, Status } from "./rows";

/** A provider of models, signed in to in the browser. */
export const AccountRow = ({
    provider,
    detail,
    account,
    signIn = "Sign in",
    signOut = "Sign out",
}: {
    provider: Provider;
    detail: string;
    account: Account;
    /** What the sign-in button says. */
    signIn?: ReactNode;
    signOut?: string;
}) => (
    <Row
        name={PROVIDER_NAMES[provider]}
        status={
            account.status === "ready" ? (
                <Status tone="ready">Signed in</Status>
            ) : account.status === "waiting" ? (
                <Status tone="busy">Waiting for sign-in</Status>
            ) : account.error ? (
                <Status tone="error">{account.error}</Status>
            ) : (
                <Status tone="off">Not signed in</Status>
            )
        }
        detail={detail}
    >
        {account.status === "none" ? (
            <Button size="sm" onClick={() => void act("signInTo", provider)}>
                {signIn}
            </Button>
        ) : (
            <Button
                size="sm"
                variant="outline"
                onClick={() =>
                    void act(
                        account.status === "waiting"
                            ? "cancelSignInTo"
                            : "signOutOf",
                        provider,
                    )
                }
            >
                {account.status === "waiting" ? "Cancel" : signOut}
            </Button>
        )}
    </Row>
);
