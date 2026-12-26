import type { ReactNode } from "react";
import { navigate } from "../../hooks/use-search-state.ts";

export const Link = ({
    to,
    className,
    children,
}: {
    to: string;
    className?: string;
    children: ReactNode;
}) => (
    <a
        href={to}
        className={className}
        onClick={(event) => {
            if (
                event.metaKey ||
                event.ctrlKey ||
                event.shiftKey ||
                event.button
            )
                return;
            event.preventDefault();
            navigate(to);
            window.scrollTo(0, 0);
        }}
    >
        {children}
    </a>
);
