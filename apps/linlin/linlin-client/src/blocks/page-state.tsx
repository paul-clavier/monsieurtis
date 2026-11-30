import { ApiError } from "@/api/http";
import { apiErrorMessage, useI18n } from "@/i18n/i18n";
import { Button } from "@monsieurtis/ui/components/button";
import {
    Empty,
    EmptyContent,
    EmptyDescription,
    EmptyHeader,
    EmptyMedia,
    EmptyTitle,
} from "@monsieurtis/ui/components/empty";
import { Skeleton } from "@monsieurtis/ui/components/skeleton";
import { useQueryErrorResetBoundary } from "@tanstack/react-query";
import type { ErrorComponentProps } from "@tanstack/react-router";
import { Link, useRouter } from "@tanstack/react-router";
import { CookingPotIcon } from "lucide-react";
import { useEffect } from "react";

export const PageError = ({ error, reset }: ErrorComponentProps) => {
    const router = useRouter();
    const queryErrorResetBoundary = useQueryErrorResetBoundary();
    const { t } = useI18n();

    useEffect(() => {
        queryErrorResetBoundary.reset();
    }, [queryErrorResetBoundary]);

    const notFound = error instanceof ApiError && error.status === 404;

    return (
        <Empty className="surface mx-auto mt-10 max-w-lg">
            <EmptyHeader>
                <EmptyMedia variant="icon">
                    <CookingPotIcon />
                </EmptyMedia>
                <EmptyTitle className="heading">
                    {notFound ? t.errorPage.notFound : t.errorPage.generic}
                </EmptyTitle>
                <EmptyDescription>{apiErrorMessage(error, t)}</EmptyDescription>
            </EmptyHeader>
            <EmptyContent className="flex-row justify-center">
                <Button variant="outline" asChild>
                    <Link to="/">{t.common.backToIndex}</Link>
                </Button>
                {!notFound && (
                    <Button
                        onClick={() => {
                            reset();
                            void router.invalidate();
                        }}
                    >
                        {t.common.tryAgain}
                    </Button>
                )}
            </EmptyContent>
        </Empty>
    );
};

export const SetupsPagePending = () => (
    <div className="setup-grid">
        {Array.from({ length: 6 }, (_, index) => (
            <div key={index} className="surface flex flex-col gap-4 p-4">
                <Skeleton className="aspect-[4/3] w-full" />
                <Skeleton className="h-6 w-2/3" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-1/2" />
            </div>
        ))}
    </div>
);
