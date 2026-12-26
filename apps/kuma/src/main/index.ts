import type { ApiMethod, KumaApi, PushMessage } from "#shared/api";
import { BROWSER_PARTITION } from "#shared/api";
import { serverModel } from "#shared/models";
import type { Topic } from "#shared/types";
import {
    app,
    BrowserWindow,
    dialog,
    session as electronSession,
    ipcMain,
    Notification,
    protocol,
    safeStorage,
    shell,
} from "electron";
import { chmodSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve as resolvePath } from "node:path";
import { fileURLToPath } from "node:url";
import { createApi } from "./app-api";
import { ARTEFACT_SCHEME, serveArtefact } from "./artefacts";
import { Auth } from "./auth";
import { MOCK_KEYCHAIN } from "./connectors/browser";
import { createCore } from "./core";
import { keychainCipher, keychainKey } from "./keychain";
import { modalToken } from "./keys";
import { keepParents } from "./laptop-logins";
import { createMenu } from "./menu";
import type { ServerAccess } from "./modal";
import { deleteServer, deployServer } from "./modal";
import { createFolders, loadShellPath, paths } from "./paths";
import { thisComputer } from "./place";
import { Remote } from "./remote";
import { Terminals } from "./terminal";
import { RELEASES, Updates } from "./updates";

/** Read only when running from the sources, never by the packaged app. */
const dev = app.isPackaged ? {} : process.env;
const noAuth = dev.KUMA_NO_AUTH === "1";
const openrouterUrl = dev.KUMA_OPENROUTER_URL ?? "https://openrouter.ai";
const issuer = dev.KUMA_ISSUER_URL ?? "https://oauth.monsieurtis.com";
const chatgptUrls = dev.KUMA_CHATGPT_URL
    ? { auth: dev.KUMA_CHATGPT_URL, api: `${dev.KUMA_CHATGPT_URL}/v1` }
    : { auth: "https://auth.openai.com", api: "https://api.openai.com/v1" };

app.setName("Kuma");
if (dev.KUMA_HOME) app.setPath("userData", join(dev.KUMA_HOME, "electron"));

// Looking up a name says it to whoever has the domain.
app.commandLine.appendSwitch("blink-settings", "dnsPrefetchingEnabled=false");
protocol.registerSchemesAsPrivileged([
    { scheme: ARTEFACT_SCHEME, privileges: { standard: true, secure: true } },
]);

/** The one that comes with Chromium. It is on this computer. */
const PDF_VIEWER = "chrome-extension://mhjfbmdgcfjbbpaeojofohoefgiehjai/";

let window: BrowserWindow | null = null;

const push = (message: PushMessage) =>
    window?.webContents.send("push", message);
/** Told when what the server is given may have changed. */
let setupChanged = () => {};
const changed = (...topics: Topic[]) => {
    push({ type: "changed", topics });
    if (topics.some((t) => ["profiles", "skills", "state"].includes(t)))
        setupChanged();
};

/** Pages of the browser panel are the web's: they get nothing of Kuma. */
const guardBrowserPanel = ({ webContents }: BrowserWindow) => {
    const isWeb = (url: string) => /^https?:/i.test(url);
    webContents.on("will-attach-webview", (event, preferences, params) => {
        delete preferences.preload;
        Object.assign(preferences, {
            nodeIntegration: false,
            nodeIntegrationInSubFrames: false,
            contextIsolation: true,
            sandbox: true,
            webSecurity: true,
        });
        if (params.partition !== BROWSER_PARTITION || !isWeb(params.src ?? ""))
            event.preventDefault();
    });
    webContents.on("did-attach-webview", (_event, page) => {
        // The panel has one tab: a link to a new one opens in its place.
        page.setWindowOpenHandler(({ url }) => {
            if (isWeb(url)) void page.loadURL(url).catch(() => undefined);
            return { action: "deny" };
        });
        page.on("will-frame-navigate", (event) => {
            if (event.isMainFrame && !isWeb(event.url)) event.preventDefault();
        });
    });
    // No camera, no location, no notifications.
    electronSession
        .fromPartition(BROWSER_PARTITION)
        .setPermissionRequestHandler((_contents, permission, answer) =>
            answer(
                permission === "fullscreen" ||
                    permission === "clipboard-sanitized-write",
            ),
        );
};

const openWindow = () => {
    if (window) {
        window.show();
        return;
    }
    const devServer = dev.ELECTRON_RENDERER_URL;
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
            // The preload script closes the frames of artefacts.
            nodeIntegrationInSubFrames: true,
            // The browser panel. What it may be is set below.
            webviewTag: true,
            // Shows PDF files.
            plugins: true,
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
        const allowed = [`${ARTEFACT_SCHEME}://`, PDF_VIEWER];
        if (event.isMainFrame || !allowed.some((a) => event.url.startsWith(a)))
            event.preventDefault();
    });
    window.webContents.session.setPermissionRequestHandler(
        (_contents, permission, answer) =>
            answer(permission === "clipboard-sanitized-write"),
    );
    // It needs no network, so it has none, whatever an artefact in it tries. The
    // browser panel has its own session.
    window.webContents.setWebRTCIPHandlingPolicy("disable_non_proxied_udp");
    void window.webContents.session.setProxy({
        mode: "fixed_servers",
        proxyRules: "http=127.0.0.1:9;https=127.0.0.1:9;socks=127.0.0.1:9",
        proxyBypassRules: devServer ? "<local>" : "<-loopback>",
    });
    guardBrowserPanel(window);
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

/** The Claude API is gone (Claude Code took its place): its CLI, and its login. */
const removeClaude = () => {
    for (const path of [
        join(paths.accesses, "claude"),
        join(paths.programs, "ant-2.24.0"),
    ])
        rmSync(path, { recursive: true, force: true });
};

const start = async () => {
    createFolders();
    keepParents();
    removeClaude();
    await loadShellPath();
    installCli();

    const electronCipher = {
        encrypt: (text: string) => safeStorage.encryptString(text),
        decrypt: (data: Buffer) => safeStorage.decryptString(data),
    };
    const mockKeychain = app.commandLine.hasSwitch(MOCK_KEYCHAIN);
    const ownCipher =
        process.platform === "darwin" && !mockKeychain
            ? keychainCipher(() => keychainKey(paths.root), electronCipher)
            : null;

    const core = await createCore({
        cipher: ownCipher ?? electronCipher,
        urls: { openrouter: openrouterUrl, chatgpt: chatgptUrls },
        sandboxes: false,
        mockKeychain,
        openExternal: (url) => shell.openExternal(url),
        changed,
        onEvent: (sessionId, event, seq) =>
            push({ type: "conversation", sessionId, event, seq }),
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
        place: (parts) =>
            thisComputer({
                piCli: join(
                    dirname(
                        fileURLToPath(
                            import.meta
                                .resolve("@earendil-works/pi-coding-agent"),
                        ),
                    ),
                    "cli.js",
                ),
                extension: join(import.meta.dirname, "pi-extension.js"),
                ...parts,
            }),
    });

    const { store, skills, sessions, hub, accounts, defaultModel, triggers } =
        core;
    if (ownCipher) store.renewSecrets(ownCipher.isCurrent);

    const updates = new Updates({
        version: app.getVersion(),
        // …/Kuma.app/Contents/MacOS/Kuma
        app: app.isPackaged ? resolvePath(process.execPath, "../../..") : null,
        folder: paths.updates,
        releases: dev.KUMA_RELEASES ?? RELEASES,
        token: async () => (await auth.account())?.token ?? null,
        changed: () => changed("state"),
        quit: () => app.quit(),
    });

    const terminals = new Terminals((sessionId, data) =>
        push({ type: "terminal", sessionId, data }),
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
                terminals.closeAll();
                remote.close();
                return;
            }
            openWindow();
            triggers.watch();
            void remote.connect();
        },
    );

    const remoteFolder = join(import.meta.dirname, "../remote");
    const remote: Remote = new Remote({
        store,
        changed,
        push,
        setup: () => ({
            openrouterKey: accounts.openrouter.key(),
            model: serverModel(store.setting("model")),
            profiles: store.profiles(),
            groups: store.groups(),
            skills: skills.list(),
        }),
        deploy: async (earlier) =>
            dev.KUMA_REMOTE
                ? (JSON.parse(dev.KUMA_REMOTE) as ServerAccess)
                : deployServer(remoteFolder, earlier, modalToken(store)),
        delete: async () => {
            if (!dev.KUMA_REMOTE)
                await deleteServer(remoteFolder, modalToken(store));
        },
    });

    setupChanged = () => remote.setupChanged();

    const local = createApi({
        store,
        auth,
        noAuth,
        skills,
        sessions,
        hub,
        triggers,
        accounts,
        defaultModel,
        place: core.place,
        remote: () => remote.state(),
        desktop: {
            pick: async (options) => {
                const { filePaths } = window
                    ? await dialog.showOpenDialog(window, options)
                    : await dialog.showOpenDialog(options);
                return filePaths;
            },
            openExternal: (url) => shell.openExternal(url),
            trash: (path) => shell.trashItem(path),
            save: async (name, data) => {
                const options = {
                    defaultPath: join(app.getPath("downloads"), name),
                };
                const { filePath } = window
                    ? await dialog.showSaveDialog(window, options)
                    : await dialog.showSaveDialog(options);
                if (filePath) writeFileSync(filePath, data);
            },
            reveal: (path) => shell.showItemInFolder(path),
            terminals,
        },
        updates,
        changed,
    });
    const api = remote.join(local);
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

    protocol.handle(ARTEFACT_SCHEME, ({ url }) =>
        serveArtefact((id) => Promise.resolve(api.readArtefact(id)), url),
    );
    createMenu((command) => {
        openWindow();
        push({ type: "command", command });
    });
    openWindow();
    app.on("activate", openWindow);
    // Webhooks and routines may have run there in the meantime.
    app.on("browser-window-focus", () => remote.look());
    app.on("second-instance", openWindow);

    hub.cli.refreshAccounts();
    hub.mcp.connectAll();
    updates.watch();
    void auth.check();
    void accounts.claude.check();
    // Triggers act for the user: they wait for a sign-in, like the window.
    if (noAuth || auth.user()) {
        triggers.watch();
        void remote.connect();
    }
    changed("state");

    app.on("before-quit", (event) => {
        triggers.close();
        sessions.closeAll();
        terminals.closeAll();
        for (const account of Object.values(accounts)) account.cancel();
        remote.close();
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
