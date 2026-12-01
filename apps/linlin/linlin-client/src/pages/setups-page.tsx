import {
    setupListQueryOptions,
    tagsQueryOptions,
    viewsQueryOptions,
} from "@/api/setups";
import { SetupCard } from "@/blocks/setup-card";
import { SetupFilters } from "@/blocks/setup-filters";
import { useI18n } from "@/i18n/i18n";
import { useAuth } from "@monsieurtis/ory-react";
import { Button } from "@monsieurtis/ui/components/button";
import {
    Empty,
    EmptyContent,
    EmptyDescription,
    EmptyHeader,
    EmptyMedia,
    EmptyTitle,
} from "@monsieurtis/ui/components/empty";
import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi, Link } from "@tanstack/react-router";
import { NotebookPenIcon } from "lucide-react";

const route = getRouteApi("/");

export const SetupsPage = () => {
    const search = route.useSearch();
    const { data: setups } = useSuspenseQuery(setupListQueryOptions(search));
    const { data: tags } = useSuspenseQuery(tagsQueryOptions());
    const { data: views } = useSuspenseQuery(viewsQueryOptions());
    const { isAuthenticated } = useAuth();
    const { t } = useI18n();

    return (
        <div className="flex flex-col gap-6">
            <SetupFilters tags={tags} views={views} />
            <p className="eyebrow">{t.setups.count(setups.length)}</p>
            {setups.length === 0 ? (
                <Empty className="surface">
                    <EmptyHeader>
                        <EmptyMedia variant="icon">
                            <NotebookPenIcon />
                        </EmptyMedia>
                        <EmptyTitle className="heading">
                            {t.setups.nothingMatches}
                        </EmptyTitle>
                        <EmptyDescription>
                            {isAuthenticated
                                ? t.setups.emptySignedIn
                                : t.setups.emptySignedOut}
                        </EmptyDescription>
                    </EmptyHeader>
                    {isAuthenticated && (
                        <EmptyContent>
                            <Button asChild>
                                <Link to="/setups/new">
                                    {t.layout.newSetup}
                                </Link>
                            </Button>
                        </EmptyContent>
                    )}
                </Empty>
            ) : (
                <div className="setup-grid">
                    {setups.map((setup) => (
                        <SetupCard key={setup.id} setup={setup} />
                    ))}
                </div>
            )}
        </div>
    );
};
