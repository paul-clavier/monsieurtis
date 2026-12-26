import { act, useApi } from "#/api";
import type { Provider } from "#shared/models";
import { PROVIDER_NAMES, PROVIDERS } from "#shared/models";
import { Button } from "@monsieurtis/ui/components/button";
import { Spinner } from "@monsieurtis/ui/components/spinner";
import { useState } from "react";
import { ChatGptLogo } from "./chatgpt";
import { KeyDialog } from "./keys";

/** Before anything can answer: the one thing to do, and its other ways. */
export const FirstStart = () => {
    const { data: state } = useApi("getState");
    const [adding, setAdding] = useState<"gemini" | "groq" | null>(null);
    if (!state) return null;
    const waiting = PROVIDERS.find(
        (p) => state.accounts[p].status === "waiting",
    );
    const error = PROVIDERS.map((p) => state.accounts[p].error).find(Boolean);
    const signIn = (provider: Provider) => () => void act("signInTo", provider);

    return (
        <section className="flex flex-col items-start gap-5 rounded-2xl border bg-card p-6 shadow-sm">
            <div className="flex flex-col gap-1.5">
                <h2 className="text-lg font-semibold">
                    Kuma needs a model to answer you
                </h2>
                <p className="text-sm text-muted-foreground">
                    OpenRouter has free ones. Sign in there once, in your
                    browser, and you can start.
                </p>
            </div>
            {waiting ? (
                <div className="flex items-center gap-3 text-sm">
                    <Spinner />
                    Finish signing in to {PROVIDER_NAMES[waiting]} in your
                    browser
                    <Button
                        size="sm"
                        variant="outline"
                        onClick={() => void act("cancelSignInTo", waiting)}
                    >
                        Cancel
                    </Button>
                </div>
            ) : (
                <>
                    <Button onClick={signIn("openrouter")}>
                        Start with free models
                    </Button>
                    <div className="-ml-3 flex flex-wrap items-center gap-1">
                        <Button
                            size="sm"
                            variant="ghost"
                            onClick={signIn("chatgpt")}
                        >
                            <ChatGptLogo /> Use my ChatGPT plan
                        </Button>
                        <Button
                            size="sm"
                            variant="ghost"
                            onClick={signIn("claude")}
                        >
                            Use my Claude plan
                        </Button>
                        <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setAdding("gemini")}
                        >
                            Use my Gemini key
                        </Button>
                        <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setAdding("groq")}
                        >
                            Use my Groq key
                        </Button>
                    </div>
                </>
            )}
            {error && !waiting && (
                <p role="alert" className="text-sm text-destructive">
                    {error}
                </p>
            )}
            <KeyDialog name={adding} onClose={() => setAdding(null)} />
        </section>
    );
};
