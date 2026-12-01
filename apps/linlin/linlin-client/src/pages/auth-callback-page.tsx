import { oidc } from "@/api/auth";
import { useI18n } from "@/i18n/i18n";
import { Button } from "@monsieurtis/ui/components/button";
import { useRouter } from "@tanstack/react-router";
import { Loader2Icon } from "lucide-react";
import { useEffect, useState } from "react";

// The authorization code is single-use: make sure StrictMode's double effect
// (or a re-render) never exchanges it twice.
let exchange: Promise<string> | null = null;

export const AuthCallbackPage = () => {
    const router = useRouter();
    const { t } = useI18n();
    /** `""`: failed without a message. */
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        exchange ??= oidc.handleCallback();
        exchange
            .then((returnTo) => router.history.replace(returnTo))
            .catch((reason: unknown) =>
                setError(reason instanceof Error ? reason.message : ""),
            )
            .finally(() => {
                exchange = null;
            });
    }, [router]);

    return (
        <article className="surface sheet mx-auto flex max-w-md flex-col items-center gap-4 text-center">
            {error !== null ? (
                <>
                    <h1 className="heading">{t.auth.couldNotSignIn}</h1>
                    <p className="text-muted-foreground">
                        {error || t.auth.failed}
                    </p>
                    <div className="flex gap-3">
                        <Button
                            variant="ghost"
                            onClick={() => router.history.replace("/")}
                        >
                            {t.common.backToIndex}
                        </Button>
                        <Button onClick={() => void oidc.login("/")}>
                            {t.common.tryAgain}
                        </Button>
                    </div>
                </>
            ) : (
                <>
                    <Loader2Icon className="size-6 animate-spin" />
                    <p className="eyebrow">{t.auth.signingIn}</p>
                </>
            )}
        </article>
    );
};
