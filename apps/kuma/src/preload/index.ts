import type { KumaBridge, PushMessage } from "#shared/api";
import { contextBridge, ipcRenderer } from "electron";

const bridge: KumaBridge = {
    invoke: (method, ...args) =>
        ipcRenderer.invoke("invoke", method, args).catch((error: Error) => {
            // Electron puts "Error invoking remote method…" in front.
            throw new Error(
                error.message.replace(/^.*?'invoke': (\w*Error: )?/, ""),
            );
        }),
    onPush: (listener) => {
        const handler = (_event: unknown, message: PushMessage) =>
            listener(message);
        ipcRenderer.on("push", handler);
        return () => ipcRenderer.off("push", handler);
    },
    platform: process.platform,
};

/**
 * An artefact has no network, but no policy covers WebRTC: the name of a server
 * it asks for is looked up, which tells it to whoever has that name. This runs
 * in each frame before the page does. A frame of a `javascript:` address is the
 * one it doesn't run in: only the first policy named "default" counts, and this
 * one refuses those (`artefacts.ts` requires it).
 */
const closeFrame = () => {
    const page = window as unknown as Record<string, unknown> & {
        trustedTypes: {
            createPolicy: (name: string, rules: object) => unknown;
        };
    };
    delete page.RTCPeerConnection;
    delete page.webkitRTCPeerConnection;
    try {
        page.trustedTypes.createPolicy("default", {
            createHTML: (text: string) => text,
            createScriptURL: (text: string) => text,
            createScript: (text: string, _type: string, sink: string) =>
                sink.startsWith("Location") ? null : text,
        });
    } catch {
        // Not a page of an artefact: the PDF viewer has its own.
    }
};

// Kuma itself is the window's page, and nothing in it.
if (process.isMainFrame) contextBridge.exposeInMainWorld("kuma", bridge);
else contextBridge.executeInMainWorld({ func: closeFrame });
