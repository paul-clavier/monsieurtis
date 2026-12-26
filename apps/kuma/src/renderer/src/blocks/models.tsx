import { act, useApi } from "#/api";
import { Button } from "@monsieurtis/ui/components/button";
import { useState } from "react";
import { AccountRow } from "./account-row";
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
                    {(fold) => (
                        <AccountRow
                            {...fold}
                            provider="openrouter"
                            detail="Free models"
                            account={accounts.openrouter}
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
                    )}
                </WithUsage>
                <WithUsage provider="chatgpt">
                    {(fold) => (
                        <AccountRow
                            {...fold}
                            provider="chatgpt"
                            detail="Use your ChatGPT plan"
                            account={accounts.chatgpt}
                        />
                    )}
                </WithUsage>
                <WithUsage provider="claude">
                    {(fold) => (
                        <AccountRow
                            {...fold}
                            provider="claude"
                            detail="Use your Claude plan, through Claude Code on this computer"
                            account={accounts.claude}
                        />
                    )}
                </WithUsage>
                <WithUsage provider="gemini">
                    {(fold) => (
                        <KeyRow
                            {...fold}
                            name="gemini"
                            error={accounts.gemini.error}
                        />
                    )}
                </WithUsage>
                <WithUsage provider="groq">
                    {(fold) => (
                        <KeyRow
                            {...fold}
                            name="groq"
                            error={accounts.groq.error}
                        />
                    )}
                </WithUsage>
            </Rows>
            <KeyDialog
                name={adding ? "openrouter" : null}
                onClose={() => setAdding(false)}
            />
        </Section>
    );
};
