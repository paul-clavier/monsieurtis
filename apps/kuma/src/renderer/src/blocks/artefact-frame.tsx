import { invoke } from "#/api";
import { useEffect, useRef } from "react";

/** Shows an artefact, and answers when it reads or saves its data. */
export const ArtefactFrame = ({ id, title }: { id: string; title: string }) => {
    const frame = useRef<HTMLIFrameElement>(null);

    useEffect(() => {
        const onMessage = async (event: MessageEvent) => {
            const source = frame.current?.contentWindow;
            if (!source || event.source !== source) return;
            const { kuma, method, value } = event.data as {
                kuma?: number;
                method?: string;
                value?: unknown;
            };
            if (typeof kuma !== "number") return;
            let answer: unknown = null;
            if (method === "getState") {
                const state = await invoke("getArtefactState", id);
                answer = state ? JSON.parse(state) : null;
            }
            if (method === "setState")
                await invoke("setArtefactState", id, JSON.stringify(value));
            source.postMessage({ kuma, value: answer }, "*");
        };
        const listener = (event: MessageEvent) => void onMessage(event);
        window.addEventListener("message", listener);
        return () => window.removeEventListener("message", listener);
    }, [id]);

    return (
        <iframe
            ref={frame}
            title={title}
            src={`kuma-artefact://${id}/`}
            sandbox="allow-scripts allow-forms allow-modals"
            className="size-full bg-white"
        />
    );
};
