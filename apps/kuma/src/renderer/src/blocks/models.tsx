import { act, useApi } from "#/api";
import { Button } from "@monsieurtis/ui/components/button";
import { useState } from "react";
import { AccountRow } from "./account-row";
import { ChatGptLogo } from "./chatgpt";
import { KeyDialog, KeyRow } from "./keys";
import { ModelSelect } from "./profile-select";
import { Row, Rows, Section } from "./rows";
import { WithUsage } from "./usage";

/** Every provider of models, whether it is signed in to or takes a key. */
export const ModelsSection = () => {
    const { data: state } = useApi("getState");
    const [adding, setAdding] = useState(false);
    if (!state) return null;
    const { accounts } = state;
    return (
        <Section title="Models">
            <Rows>
                <Row name="Default model">
                    <ModelSelect
                        value={state.model}
                        onChange={(model) => void act("setModel", model)}
                    />
                </Row>
                <WithUsage provider="openrouter">
                    <AccountRow
                        provider="openrouter"
                        detail="Free models"
                        account={accounts.openrouter}
                        // It may be a key that was pasted.
                        signOut="Disconnect"
                        other={
                            <Button
                                size="sm"
                                variant="outline"
                                aria-label="Add the OpenRouter key"
                                onClick={() => setAdding(true)}
                            >
                                Add key
                            </Button>
                        }
                    />
                </WithUsage>
                <WithUsage provider="chatgpt">
                    <AccountRow
                        provider="chatgpt"
                        detail="Use your ChatGPT plan"
                        account={accounts.chatgpt}
                        signIn={
                            <>
                                <ChatGptLogo /> Continue with ChatGPT
                            </>
                        }
                    />
                </WithUsage>
                <WithUsage provider="claude">
                    <AccountRow
                        provider="claude"
                        detail="Use your Claude plan, through Claude Code on this computer"
                        account={accounts.claude}
                        signIn="Use Claude Code"
                        signOut="Stop using"
                    />
                </WithUsage>
                <WithUsage provider="gemini">
                    <KeyRow name="gemini" error={accounts.gemini.error} />
                </WithUsage>
                <WithUsage provider="groq">
                    <KeyRow name="groq" error={accounts.groq.error} />
                </WithUsage>
            </Rows>
            <KeyDialog
                name={adding ? "openrouter" : null}
                onClose={() => setAdding(false)}
            />
        </Section>
    );
};
