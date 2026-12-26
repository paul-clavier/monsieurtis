import { useApi } from "#/api";
import { FirstStart } from "#/blocks/first-start";
import { NewSessionForm } from "#/blocks/new-session-form";
import { PawLogo } from "#/blocks/paws";
import { Row, Rows, Section } from "#/blocks/rows";
import { SessionState } from "#/blocks/session-state";
import { useNavigation } from "#/hooks/navigation";
import { PageHeader } from "#/layouts/page";
import { timeAgo } from "#/utils/format";

const RECENT = 5;

export const HomePage = () => {
    const { go } = useNavigation();
    const { data: sessions = [] } = useApi("listSessions");
    const { data: state } = useApi("getState");
    const hasModel =
        !state ||
        Object.values(state.accounts).some((a) => a.status === "ready");
    const waiting = sessions.filter((s) => s.status === "waiting");
    const recent = sessions
        .filter((s) => s.status !== "waiting")
        .toSorted((a, b) => b.updatedAt - a.updatedAt)
        .slice(0, RECENT);

    const list = (title: string, shown: typeof sessions) =>
        shown.length > 0 && (
            <Section title={title}>
                <Rows>
                    {shown.map((session) => (
                        <Row
                            key={session.id}
                            name={session.title}
                            status={<SessionState session={session} />}
                            onOpen={() =>
                                go({ page: "session", id: session.id })
                            }
                        >
                            <span className="text-xs text-muted-foreground tabular-nums">
                                {timeAgo(session.updatedAt)}
                            </span>
                        </Row>
                    ))}
                </Rows>
            </Section>
        );

    return (
        <div className="flex h-full flex-col">
            <PageHeader />
            <div className="min-h-0 flex-1 overflow-y-auto">
                <div className="mx-auto flex w-full max-w-3xl flex-col gap-10 px-8 pt-[7vh] pb-12">
                    <div className="flex flex-col gap-6">
                        <h1 className="flex items-center gap-3 text-3xl font-semibold tracking-tight">
                            <PawLogo className="size-9 text-paw" />
                            Kuma
                        </h1>
                        {hasModel ? <NewSessionForm /> : <FirstStart />}
                    </div>
                    {list("Needs you", waiting)}
                    {list("Recent", recent)}
                </div>
            </div>
        </div>
    );
};
