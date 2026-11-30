import { oidc } from "@/api/auth";
import { Button } from "@monsieurtis/ui/components/button";
import { useRouter } from "@tanstack/react-router";
import { Loader2Icon } from "lucide-react";
import { useEffect, useState } from "react";

// The authorization code is single-use: make sure StrictMode's double effect
// (or a re-render) never exchanges it twice.
let exchange: Promise<string> | null = null;

export const AuthCallbackPage = () => {
    const router = useRouter();
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        exchange ??= oidc.handleCallback();
        exchange
            .then((returnTo) => router.history.replace(returnTo))
            .catch((reason: unknown) =>
                setError(
                    reason instanceof Error
                        ? reason.message
                        : "Sign-in failed, please try again",
                ),
            )
            .finally(() => {
                exchange = null;
            });
    }, [router]);

    return (
        <article className="surface sheet mx-auto flex max-w-md flex-col items-center gap-4 text-center">
            {error ? (
                <>
                    <h1 className="heading">Could not sign you in</h1>
                    <p className="text-muted-foreground">{error}</p>
                    <div className="flex gap-3">
                        <Button
                            variant="ghost"
                            onClick={() => router.history.replace("/")}
                        >
                            Back to the index
                        </Button>
                        <Button onClick={() => void oidc.login("/")}>
                            Try again
                        </Button>
                    </div>
                </>
            ) : (
                <>
                    <Loader2Icon className="size-6 animate-spin" />
                    <p className="eyebrow">Signing you in…</p>
                </>
            )}
        </article>
    );
};
