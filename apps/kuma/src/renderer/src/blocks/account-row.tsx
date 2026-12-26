import { act } from "#/api";
import type { Provider } from "#shared/models";
import { PROVIDER_NAMES } from "#shared/models";
import type { Account } from "#shared/types";
import { Button } from "@monsieurtis/ui/components/button";
import type { ReactNode } from "react";
import { useState } from "react";
import type { Deletion } from "./confirm-delete";
import { ConfirmDelete } from "./confirm-delete";
import { Row, RowDelete, Status } from "./rows";
import type { Fold } from "./usage";

/** A provider of models, signed in to in the browser. */
export const AccountRow = ({
    provider,
    detail,
    account,
    other,
    ...fold
}: Fold & {
    provider: Provider;
    detail: string;
    account: Account;
    /** Another way in, before the sign-in. */
    other?: ReactNode;
}) => {
    const [deletion, setDeletion] = useState<Deletion | null>(null);
    const name = PROVIDER_NAMES[provider];
    const { status, error } = account;
    return (
        <>
            <Row
                {...fold}
                name={name}
                status={
                    status === "ready" ? (
                        <Status tone="ready">Ready</Status>
                    ) : status === "waiting" ? (
                        <Status tone="busy">Waiting for sign-in</Status>
                    ) : error ? (
                        <Status tone="error">{error}</Status>
                    ) : (
                        <Status tone="off">Not set up</Status>
                    )
                }
                detail={detail}
            >
                {status === "none" && (
                    <>
                        {other}
                        <Button
                            size="sm"
                            variant="outline"
                            aria-label={`Connect ${name}`}
                            onClick={() => void act("signInTo", provider)}
                        >
                            Connect
                        </Button>
                    </>
                )}
                {status === "waiting" && (
                    <Button
                        size="sm"
                        variant="outline"
                        onClick={() => void act("cancelSignInTo", provider)}
                    >
                        Cancel
                    </Button>
                )}
                {status === "ready" && (
                    <RowDelete
                        label={`Remove ${name}`}
                        onClick={() =>
                            setDeletion({
                                title: `Remove ${name} from Kuma?`,
                                detail: "Its models can't be used until you connect it again.",
                                action: "Remove",
                                run: () => act("signOutOf", provider),
                            })
                        }
                    />
                )}
            </Row>
            <ConfirmDelete
                deletion={deletion}
                onClose={() => setDeletion(null)}
            />
        </>
    );
};
