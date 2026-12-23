import { SidebarTrigger, useSidebar } from "@monsieurtis/ui/components/sidebar";
import { cn } from "@monsieurtis/ui/lib/utils";
import type { ReactNode } from "react";

/** The top of every page, which also moves the window. */
export const PageHeader = ({
    title,
    children,
}: {
    title: ReactNode;
    children?: ReactNode;
}) => {
    const { state } = useSidebar();
    return (
        <header
            className={cn(
                "drag flex h-12 shrink-0 items-center gap-2 border-b px-3",
                // Leaves room for the window's own buttons.
                state === "collapsed" &&
                    window.kuma.platform === "darwin" &&
                    "pl-20",
            )}
        >
            <SidebarTrigger />
            <div className="min-w-0 flex-1 truncate font-medium">{title}</div>
            <div className="flex shrink-0 items-center gap-2">{children}</div>
        </header>
    );
};

export const Page = ({
    title,
    actions,
    children,
}: {
    title: string;
    actions?: ReactNode;
    children: ReactNode;
}) => (
    <div className="flex h-full min-h-0 flex-col">
        <PageHeader title={title}>{actions}</PageHeader>
        <div className="min-h-0 flex-1 overflow-y-auto">
            <div className="mx-auto flex w-full max-w-3xl flex-col gap-8 p-6">
                {children}
            </div>
        </div>
    </div>
);
