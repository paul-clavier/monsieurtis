import { act } from "#/api";
import { memo } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

export const Markdown = memo(({ text }: { text: string }) => (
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
