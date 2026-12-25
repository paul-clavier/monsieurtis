import { act, useApi } from "#/api";
import { Button } from "@monsieurtis/ui/components/button";
import { Spinner } from "@monsieurtis/ui/components/spinner";
import { useState } from "react";
import { toast } from "sonner";
import { Row, Rows, Section, Status } from "./rows";

const UpdateButton = ({ className }: { className?: string }) => {
    const { data: state } = useApi("getState");
    const status = state?.release?.status;
    if (status === "downloading")
        return (
            <Button size="sm" disabled className={className}>
                <Spinner /> Downloading
            </Button>
        );
    return status === "ready" ? (
        <Button
            size="sm"
            className={className}
            onClick={() => void act("restartToUpdate")}
        >
            Restart to update
        </Button>
    ) : (
        <Button
            size="sm"
            className={className}
            onClick={() => void act("downloadUpdate")}
        >
            Update
        </Button>
    );
};

/** In the sidebar, once there is a new version. */
export const UpdateNotice = () => {
    const { data: state } = useApi("getState");
    const next = state?.release?.next;
    return (
        next && (
            <div className="flex items-center gap-2 rounded-md bg-sidebar-accent py-1.5 pr-1.5 pl-3 text-sm">
                <span className="min-w-0 flex-1 truncate">Kuma {next}</span>
                <UpdateButton className="h-7" />
            </div>
        )
    );
};

export const VersionSection = () => {
    const { data: state } = useApi("getState");
    const [checking, setChecking] = useState(false);
    const release = state?.release;
    if (!release) return null;
    const check = async () => {
        setChecking(true);
        const checked = await act("checkUpdate");
        setChecking(false);
        if (checked.ok && !checked.value) toast.success("Kuma is up to date");
    };
    return (
        <Section title="Kuma">
            <Rows>
                <Row
                    name={`Version ${release.version}`}
                    status={
                        release.error ? (
                            <Status tone="error">{release.error}</Status>
                        ) : (
                            release.next && (
                                <Status tone="attention">
                                    {release.next} is out
                                </Status>
                            )
                        )
                    }
                >
                    {release.next ? (
                        <UpdateButton />
                    ) : (
                        <Button
                            size="sm"
                            variant="outline"
                            disabled={checking}
                            onClick={() => void check()}
                        >
                            {checking && <Spinner />} Check for updates
                        </Button>
                    )}
                </Row>
            </Rows>
        </Section>
    );
};
