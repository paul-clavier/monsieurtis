import { SidebarTrigger, useSidebar } from "@monsieurtis/ui/components/sidebar";
import { cn } from "@monsieurtis/ui/lib/utils";
import type { ReactNode } from "react";

/** The top of every page, which also moves the window. */
export const PageHeader = ({
    title,
    divided = false,
    children,
}: {
    title?: ReactNode;
    divided?: boolean;
    children?: ReactNode;
}) => {
    const { state, isMobile } = useSidebar();
    // The sidebar has the button itself while it is open.
    const alone = state === "collapsed" || isMobile;
    return (
        <header
            className={cn(
                "drag flex h-12 shrink-0 items-center gap-2 px-3",
                divided && "border-b",
                // Leaves room for the window's own buttons.
                alone && window.kuma.platform === "darwin" && "pl-20",
            )}
        >
            {alone && <SidebarTrigger />}
            <div className="min-w-0 flex-1 truncate px-2 text-sm font-medium">
                {title}
            </div>
            <div className="flex min-w-0 shrink-0 items-center gap-2">
                {children}
            </div>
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
        <PageHeader>{actions}</PageHeader>
        <div className="min-h-0 flex-1 overflow-y-auto">
            <div className="mx-auto flex w-full max-w-3xl flex-col gap-10 px-8 pt-4 pb-16">
                <h1 className="-mb-3 truncate text-2xl font-semibold tracking-tight">
                    {title}
                </h1>
                {children}
            </div>
        </div>
    </div>
);
