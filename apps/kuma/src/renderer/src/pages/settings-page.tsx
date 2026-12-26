import { act, useApi } from "#/api";
import { AccountRow } from "#/blocks/account-row";
import { Appearance } from "#/blocks/appearance";
import { ChatGptLogo } from "#/blocks/chatgpt";
import { KeysSection } from "#/blocks/keys";
import { RemoteSection } from "#/blocks/place";
import { ModelSelect } from "#/blocks/profile-select";
import { Row, Rows, Section } from "#/blocks/rows";
import { VersionSection } from "#/blocks/update";
import { Page } from "#/layouts/page";
import { Button } from "@monsieurtis/ui/components/button";

export const SettingsPage = () => {
    const { data: state } = useApi("getState");
    if (!state) return null;

    return (
        <Page title="Settings">
            <Section title="Model">
                <Rows>
                    <AccountRow
                        provider="openrouter"
                        detail="Free models"
                        account={state.accounts.openrouter}
                    />
                    <AccountRow
                        provider="chatgpt"
                        detail="Use your ChatGPT plan"
                        account={state.accounts.chatgpt}
                        signIn={
                            <>
                                <ChatGptLogo /> Continue with ChatGPT
                            </>
                        }
                    />
                    <AccountRow
                        provider="claude"
                        detail="Use your Claude plan, through Claude Code on this computer"
                        account={state.accounts.claude}
                        signIn="Use Claude Code"
                        signOut="Stop using"
                    />
                    <Row name="Default model">
                        <ModelSelect
                            value={state.model}
                            onChange={(model) => void act("setModel", model)}
                        />
                    </Row>
                </Rows>
            </Section>
            <RemoteSection />
            <KeysSection />
            <Appearance />
            <VersionSection />
            <Section title="Account">
                <Rows>
                    <Row
                        name={
                            state.user?.name ?? state.user?.email ?? "Account"
                        }
                        detail={state.user?.name && state.user.email}
                    >
                        <Button
                            size="sm"
                            variant="outline"
                            onClick={() => void act("signOut")}
                        >
                            Sign out
                        </Button>
                    </Row>
                </Rows>
            </Section>
        </Page>
    );
};
