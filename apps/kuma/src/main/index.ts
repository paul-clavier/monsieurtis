import type { ApiMethod, KumaApi, PushMessage } from "#shared/api";
import type { Topic } from "#shared/types";
import {
    app,
    BrowserWindow,
    dialog,
    ipcMain,
    Notification,
    protocol,
    safeStorage,
    shell,
} from "electron";
import { chmodSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createApi, DEFAULT_MODEL } from "./app-api";
import { ARTEFACT_SCHEME, serveArtefact } from "./artefacts";
import { Auth } from "./auth";
import { Bridge } from "./bridge";
import { ConnectorHub } from "./connectors/hub";
import { createMenu } from "./menu";
import { createFolders, loadShellPath, paths } from "./paths";
import { Sessions } from "./sessions";
import { Skills } from "./skills";
import { Store } from "./store";
import { Triggers, WEBHOOK_PORT } from "./triggers";

/** Read only when running from the sources, never by the packaged app. */
const dev = app.isPackaged ? {} : process.env;
const noAuth = dev.KUMA_NO_AUTH === "1";
const groqUrl = dev.KUMA_GROQ_URL ?? "https://api.groq.com/openai/v1";
const issuer = dev.KUMA_ISSUER_URL ?? "https://oauth.monsieurtis.com";

app.setName("Kuma");
if (dev.KUMA_HOME) app.setPath("userData", join(dev.KUMA_HOME, "electron"));

protocol.registerSchemesAsPrivileged([
    { scheme: ARTEFACT_SCHEME, privileges: { standard: true, secure: true } },
]);

let window: BrowserWindow | null = null;

const push = (message: PushMessage) =>
    window?.webContents.send("push", message);
const changed = (...topics: Topic[]) => push({ type: "changed", topics });

const openWindow = () => {
    if (window) {
        window.show();
        return;
    }
    window = new BrowserWindow({
        width: 1280,
        height: 820,
        minWidth: 800,
        minHeight: 480,
        titleBarStyle: "hiddenInset",
        show: false,
        webPreferences: {
            preload: join(import.meta.dirname, "../preload/index.cjs"),
            sandbox: true,
            contextIsolation: true,
        },
    });
    window.once("ready-to-show", () => window?.show());
    window.on("closed", () => (window = null));
    // The window only ever shows Kuma: links open in the user's browser.
    window.webContents.setWindowOpenHandler(({ url }) => {
        if (/^https?:/.test(url)) void shell.openExternal(url);
        return { action: "deny" };
    });
    window.webContents.on("will-frame-navigate", (event) => {
        // An artefact can't leave for a page of its choice, its data in the URL.
        if (event.isMainFrame || !event.url.startsWith(`${ARTEFACT_SCHEME}:`))
            event.preventDefault();
    });
    window.webContents.session.setPermissionRequestHandler(
        (_contents, permission, answer) =>
            answer(permission === "clipboard-sanitized-write"),
    );
    const devServer = dev.ELECTRON_RENDERER_URL;
    if (devServer) void window.loadURL(devServer);
    else
        void window.loadFile(
            join(import.meta.dirname, "../renderer/index.html"),
        );
};

/** Puts `kuma` in `~/.kuma/bin`, run by the app's own binary. */
const installCli = () => {
    const file = join(paths.bin, "kuma");
    const quoted = (value: string) => `'${value.replaceAll("'", `'\\''`)}'`;
    writeFileSync(
        file,
        `#!/bin/sh\nELECTRON_RUN_AS_NODE=1 exec ${quoted(process.execPath)} ${quoted(join(import.meta.dirname, "kuma-cli.js"))} "$@"\n`,
    );
    chmodSync(file, 0o755);
};

const start = async () => {
    createFolders();
    await loadShellPath();
    installCli();

    const store = new Store(paths.db, {
        encrypt: (text) => safeStorage.encryptString(text),
        decrypt: (data) => safeStorage.decryptString(data),
    });
    const skills = new Skills(paths.skills);
    let bridgeUrl = "";

    const sessions: Sessions = new Sessions({
        store,
        skills,
        bridge: () => bridge,
        hub: () => hub,
        piCli: join(
            dirname(
                fileURLToPath(
                    import.meta.resolve("@earendil-works/pi-coding-agent"),
                ),
            ),
            "cli.js",
        ),
        extension: join(import.meta.dirname, "pi-extension.js"),
        bridgeUrl: () => bridgeUrl,
        defaultModel: () => store.setting("model") ?? DEFAULT_MODEL,
        onEvent: (sessionId, event) =>
            push({ type: "conversation", sessionId, event }),
        onChange: () => changed("sessions"),
        onAttention: (session, message) => {
            if (window?.isFocused()) return;
            const notification = new Notification({
                title: session.title,
                body: message,
            });
            notification.on("click", () => {
                openWindow();
                push({ type: "open-session", sessionId: session.id });
            });
            notification.show();
        },
    });

    const hub: ConnectorHub = new ConnectorHub(
        store,
        skills,
        (question) => sessions.ask(question),
        (topic) =>
            topic === "localTools"
                ? changed("localTools", "connectors")
                : changed(topic),
    );

    const context = (sessionId: string, signal: AbortSignal) => {
        const session = store.session(sessionId);
        if (!session) throw new Error("This session was deleted");
        return { session, folder: sessions.folder(session), signal };
    };
    const bridge: Bridge = new Bridge(
        {
            groqKey: () => store.secret("groq"),
            tools: (id) =>
                hub.agentTools(
                    context(id, new AbortController().signal).session,
                ),
            call: async (id, name, args, signal) =>
                hub.call(name, args, context(id, signal)),
            authorize: async (id, name, args, signal) =>
                hub.authorize(name, args, context(id, signal)),
        },
        groqUrl,
    );
    bridgeUrl = await bridge.start();
    writeFileSync(
        join(paths.pi, "models.json"),
        JSON.stringify({
            providers: { groq: { baseUrl: `${bridgeUrl}/groq` } },
        }),
    );
    writeFileSync(
        join(paths.pi, "settings.json"),
        JSON.stringify({
            defaultProjectTrust: "never",
            cacheWarming: "off",
        }),
    );

    const auth = new Auth(
        store,
        issuer,
        (url) => shell.openExternal(url),
        () => {
            changed("state");
            if (!auth.user()) {
                // Nothing goes on in the name of someone who left.
                triggers.close();
                sessions.closeAll();
                return;
            }
            openWindow();
            void triggers.listen().then(() => changed("state"));
        },
    );

    const triggers = new Triggers(
        store,
        Number(dev.KUMA_WEBHOOK_PORT ?? WEBHOOK_PORT),
        (trigger, prompt) => {
            const { id } = store.addSession({
                kind: trigger.kind,
                title: trigger.name,
                folder: trigger.folder,
                profileId: trigger.profileId,
                model: null,
                triggerId: trigger.id,
            });
            changed("sessions");
            void sessions.send(id, prompt).catch(() => undefined);
            return id;
        },
        (triggerId) =>
            store
                .sessions()
                .some(
                    (s) =>
                        s.triggerId === triggerId &&
                        ["running", "waiting"].includes(sessions.status(s.id)),
                ),
        () => changed("triggers"),
    );

    const api = createApi({
        store,
        auth,
        noAuth,
        skills,
        sessions,
        hub,
        triggers,
        groqUrl,
        window: () => window,
        changed,
    });
    /** All that answers before someone is signed in. */
    const open = new Set<ApiMethod>(["getState", "signIn", "openExternal"]);
    ipcMain.handle(
        "invoke",
        async (event, method: ApiMethod, args: unknown[]) => {
            if (event.senderFrame !== window?.webContents.mainFrame)
                throw new Error("Not allowed");
            if (!Object.hasOwn(api, method)) throw new Error("Unknown call");
            if (!open.has(method) && !noAuth && !auth.user())
                throw new Error("Sign in first");
            return (api[method] as (...a: unknown[]) => unknown)(...args);
        },
    );

    protocol.handle(ARTEFACT_SCHEME, ({ url }) => serveArtefact(store, url));
    createMenu((command) => {
        openWindow();
        push({ type: "command", command });
    });
    openWindow();
    app.on("activate", openWindow);
    app.on("second-instance", openWindow);

    hub.cli.refreshAccounts();
    hub.mcp.connectAll();
    void auth.check();
    // Triggers act for the user: they wait for a sign-in, like the window.
    if (noAuth || auth.user()) await triggers.listen();
    changed("state");

    app.on("before-quit", (event) => {
        triggers.close();
        sessions.closeAll();
        void hub.mcp.closeAll();
        if (!hub.browser.isOpen) return;
        // Chromium writes its sign-ins down as it closes: wait for it.
        event.preventDefault();
        const timeout = new Promise((resolve) => setTimeout(resolve, 5000));
        void Promise.race([hub.browser.closeAll(), timeout]).then(() =>
            app.exit(),
        );
    });
};

if (app.requestSingleInstanceLock())
    void app
        .whenReady()
        .then(start)
        .catch((error: Error) => {
            dialog.showErrorBox("Kuma couldn't start", error.message);
            app.quit();
        });
else app.quit();

app.on("window-all-closed", () => {
    // Routines and webhooks go on without a window, as macOS apps do.
    if (process.platform !== "darwin") app.quit();
});

export type { KumaApi };
