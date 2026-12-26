import { act, useApi } from "#/api";
import { Appearance } from "#/blocks/appearance";
import { ModelsSection } from "#/blocks/models";
import { RemoteSection } from "#/blocks/place";
import { Row, Rows, Section } from "#/blocks/rows";
import { SyncSection } from "#/blocks/sync";
import { VersionSection } from "#/blocks/update";
import { Page } from "#/layouts/page";
import { Button } from "@monsieurtis/ui/components/button";

export const SettingsPage = () => {
    const { data: state } = useApi("getState");
    if (!state) return null;

    return (
        <Page title="Settings">
            <ModelsSection />
            <RemoteSection />
            <SyncSection />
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
