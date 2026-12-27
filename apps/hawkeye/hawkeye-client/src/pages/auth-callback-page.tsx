import { oidc } from "@/api/auth";
import { Message } from "@/blocks/components/message";
import { Button } from "@monsieurtis/ui/components/button";
import { useRouter } from "@tanstack/react-router";
import { useEffect, useState } from "react";

// The code works once: StrictMode's second effect must not use it again.
let exchange: Promise<string> | null = null;

export const AuthCallbackPage = () => {
    const router = useRouter();
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        exchange ??= oidc.handleCallback();
        exchange
            .then((returnTo) => router.history.replace(returnTo))
            .catch((reason: unknown) => setError(String(reason)))
            .finally(() => {
                exchange = null;
            });
    }, [router]);

    if (error === null) return <Message title="Signing in…" />;
    return (
        <Message title="The sign-in failed" detail={error}>
            <Button onClick={() => void oidc.login("/agent")}>Try again</Button>
        </Message>
    );
};
