import { useApi } from "#/api";
import { AccountSection } from "#/blocks/account";
import { Appearance } from "#/blocks/appearance";
import { ModelsSection } from "#/blocks/models";
import { RemoteSection } from "#/blocks/place";
import { SyncSection } from "#/blocks/sync";
import { VersionSection } from "#/blocks/update";
import { Page } from "#/layouts/page";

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
            <AccountSection />
        </Page>
    );
};
