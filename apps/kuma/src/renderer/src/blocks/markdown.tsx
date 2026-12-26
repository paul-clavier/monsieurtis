import { act } from "#/api";
import { memo, useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

/** Above this, showing it would stop the window for seconds. */
const MAX_SHOWN = 200_000;

/** `text`, less often while it is written: the longer, the more it costs. */
const useCalm = (text: string): string => {
    const [shown, setShown] = useState(text);
    const last = useRef(0);
    useEffect(() => {
        if (shown === text) return;
        const every = Math.min(500, 40 + text.length / 40);
        const timer = setTimeout(
            () => {
                last.current = Date.now();
                setShown(text);
            },
            Math.max(0, last.current + every - Date.now()),
        );
        return () => clearTimeout(timer);
    }, [text, shown]);
    return shown;
};

export const Markdown = ({ text }: { text: string }) => {
    const shown = useCalm(text);
    return shown.length > MAX_SHOWN ? (
        <pre className="selectable text-sm whitespace-pre-wrap">{shown}</pre>
    ) : (
        <Formatted text={shown} />
    );
};

const Formatted = memo(({ text }: { text: string }) => (
    <div className="markdown selectable">
        <ReactMarkdown
            remarkPlugins={[remarkGfm]}
            // An image would tell its server that the message was read.
            disallowedElements={["img"]}
            components={{
                a: ({ href, children }) => (
                    <a
                        href={href}
                        title={href}
                        onClick={(event) => {
                            event.preventDefault();
                            if (href) void act("openExternal", href);
                        }}
                    >
                        {children}
                    </a>
                ),
            }}
        >
            {text}
        </ReactMarkdown>
    </div>
));
