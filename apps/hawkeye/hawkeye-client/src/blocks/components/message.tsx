import type { ReactNode } from "react";

interface MessageProps {
    title: string;
    detail?: string;
    children?: ReactNode;
}

/** Instead of a page, or of a table. */
export const Message = ({ title, detail, children }: MessageProps) => (
    <div className="mx-auto flex max-w-md flex-col items-center gap-3 px-4 py-20 text-center">
        <h1 className="text-lg font-semibold">{title}</h1>
        {detail && <p className="text-muted-foreground">{detail}</p>}
        {children}
    </div>
);
