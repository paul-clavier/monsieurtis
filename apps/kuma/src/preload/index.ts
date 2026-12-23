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

contextBridge.exposeInMainWorld("kuma", bridge);
