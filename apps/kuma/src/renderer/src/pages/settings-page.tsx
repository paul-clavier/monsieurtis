import { act, useApi } from "#/api";
import { ModelSelect } from "#/blocks/profile-select";
import { Page } from "#/layouts/page";
import { Badge } from "@monsieurtis/ui/components/badge";
import { Button } from "@monsieurtis/ui/components/button";
import {
    Field,
    FieldGroup,
    FieldLabel,
} from "@monsieurtis/ui/components/field";
import { Input } from "@monsieurtis/ui/components/input";
import { useState } from "react";

export const SettingsPage = () => {
    const { data: state } = useApi("getState");
    const [key, setKey] = useState("");
    const [saving, setSaving] = useState(false);
    if (!state) return null;

    const save = async () => {
        setSaving(true);
        const saved = await act("setGroqKey", key);
        setSaving(false);
        if (saved.ok) setKey("");
    };

    return (
        <Page title="Settings">
            <FieldGroup>
                <Field>
                    <FieldLabel htmlFor="groq">
                        Groq key
                        {state.hasGroqKey && (
                            <Badge variant="secondary">Saved</Badge>
                        )}
                    </FieldLabel>
                    <form
                        className="flex gap-2"
                        onSubmit={(e) => {
                            e.preventDefault();
                            void save();
                        }}
                    >
                        <Input
                            id="groq"
                            type="password"
                            autoComplete="off"
                            placeholder={state.hasGroqKey ? "Replace" : "gsk_…"}
                            value={key}
                            onChange={(e) => setKey(e.target.value)}
                        />
                        <Button type="submit" disabled={!key.trim() || saving}>
                            Save
                        </Button>
                        {state.hasGroqKey && (
                            <Button
                                type="button"
                                variant="destructive"
                                onClick={() => void act("removeGroqKey")}
                            >
                                Remove
                            </Button>
                        )}
                    </form>
                </Field>
                <Field orientation="horizontal">
                    <FieldLabel>Default model</FieldLabel>
                    <ModelSelect
                        value={state.model}
                        onChange={(model) => void act("setModel", model)}
                    />
                </Field>
                <Field orientation="horizontal">
                    <FieldLabel>
                        {state.user?.email ?? state.user?.name ?? "Account"}
                    </FieldLabel>
                    <Button
                        variant="outline"
                        onClick={() => void act("signOut")}
                    >
                        Sign out
                    </Button>
                </Field>
            </FieldGroup>
        </Page>
    );
};
