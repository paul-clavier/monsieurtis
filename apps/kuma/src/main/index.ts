import type { ApiMethod, KumaApi, PushMessage } from "#shared/api";
import { BROWSER_PARTITION } from "#shared/api";
import type { Provider } from "#shared/models";
import { FREE_ROUTER, PROVIDERS, remoteModel } from "#shared/models";
import type { RemoteState, Topic } from "#shared/types";
import { GATEWAY_URL } from "#shared/webhook";
import {
    app,
    BrowserWindow,
    clipboard,
    dialog,
    session as electronSession,
    ipcMain,
    Notification,
    protocol,
    safeStorage,
    shell,
    webContents,
} from "electron";
import { chmodSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve as resolvePath } from "node:path";
import { fileURLToPath } from "node:url";
import { createApi } from "./app-api";
import { ARTEFACT_SCHEME, serveArtefact } from "./artefacts";
import { Auth } from "./auth";
import { BrowserPages } from "./browser-pages";
import { ChatGptAccount } from "./chatgpt-account";
import { createCore } from "./core";
import { GEMINI_URL } from "./gemini-account";
import { GROQ_URL } from "./groq-account";
import { keptFor } from "./kept";
import { keychainCipher, keychainKey } from "./keychain";
import { modalToken } from "./keys";
import { keepParents } from "./laptop-logins";
import { createMenu } from "./menu";
import type { ServerAccess } from "./modal";
import { deleteServer, deployServer, modalUsage } from "./modal";
import { createFolders, loadShellPath, paths } from "./paths";
import { thisComputer } from "./place";
import { Remote } from "./remote";
import { SessionSync } from "./session-sync";
import { Terminals } from "./terminal";
import { RELEASES, Updates } from "./updates";

/** Given to Kuma itself when trying things, away from the real keychain. */
const MOCK_KEYCHAIN = "use-mock-keychain";

/** Read only when running from the sources, never by the packaged app. */
const dev = app.isPackaged ? {} : process.env;
const noAuth = dev.KUMA_NO_AUTH === "1";
/** For tests: nothing of it shows on the screen. */
const hidden = dev.KUMA_HIDDEN === "1";
const openrouterUrl = dev.KUMA_OPENROUTER_URL ?? "https://openrouter.ai";
const issuer = dev.KUMA_ISSUER_URL ?? "https://oauth.monsieurtis.com";
const gatewayUrl = dev.KUMA_GATEWAY_URL ?? GATEWAY_URL;
const chatgptUrls = dev.KUMA_CHATGPT_URL
    ? { auth: dev.KUMA_CHATGPT_URL, api: `${dev.KUMA_CHATGPT_URL}/v1` }
    : { auth: "https://auth.openai.com", api: "https://api.openai.com/v1" };

app.setName("Kuma");
if (hidden) app.dock?.hide();
if (dev.KUMA_HOME) app.setPath("userData", join(dev.KUMA_HOME, "electron"));

// Looking up a name says it to whoever has the domain.
app.commandLine.appendSwitch("blink-settings", "dnsPrefetchingEnabled=false");
protocol.registerSchemesAsPrivileged([
    { scheme: ARTEFACT_SCHEME, privileges: { standard: true, secure: true } },
]);

/** The one that comes with Chromium. It is on this computer. */
const PDF_VIEWER = "chrome-extension://mhjfbmdgcfjbbpaeojofohoefgiehjai/";

let window: BrowserWindow | null = null;
let quitting = false;

const push = (message: PushMessage) =>
    window?.webContents.send("push", message);
/** Told when what the server is given may have changed. */
let setupChanged = () => {};
/** Told when a session changed. */
let sessionsChanged = () => {};
const changed = (...topics: Topic[]) => {
    push({ type: "changed", topics });
    if (topics.some((t) => ["profiles", "skills", "state"].includes(t)))
        setupChanged();
    if (topics.includes("sessions")) sessionsChanged();
};

/** Pages of the browser panel are the web's: they get nothing of Kuma. */
const guardBrowserPanel = ({ webContents: contents }: BrowserWindow) => {
    const isWeb = (url: string) => /^https?:/i.test(url);
    contents.on("will-attach-webview", (event, preferences, params) => {
        delete preferences.preload;
        Object.assign(preferences, {
            nodeIntegration: false,
            nodeIntegrationInSubFrames: false,
            contextIsolation: true,
            sandbox: true,
            webSecurity: true,
            // An agent goes on in it while the user looks elsewhere.
            backgroundThrottling: false,
        });
        // An agent's page starts empty.
        const src = params.src ?? "";
        if (
            params.partition !== BROWSER_PARTITION ||
            !(isWeb(src) || src === "about:blank")
        )
            event.preventDefault();
    });
    contents.on("did-attach-webview", (_event, page) => {
        // The panel has one tab: a link to a new one opens in its place.
        page.setWindowOpenHandler(({ url }) => {
            if (isWeb(url)) void page.loadURL(url).catch(() => undefined);
            return { action: "deny" };
        });
        // Nobody may be there to say if it can be left.
        page.on("will-prevent-unload", (event) => event.preventDefault());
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
        if (!hidden) window.show();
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
    window.once("ready-to-show", () => {
        if (!hidden) window?.show();
    });
    // Sessions go on without it, and it holds the pages of their browser.
    window.on("close", (event) => {
        if (quitting || process.platform !== "darwin") return;
        event.preventDefault();
        if (!window?.isFullScreen()) return window?.hide();
        // Hidden at once, it would leave a black screen.
        window.once("leave-full-screen", () => window?.hide());
        window.setFullScreen(false);
    });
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

    const pages = new BrowserPages(push);
    const core = await createCore({
        cipher: ownCipher ?? electronCipher,
        urls: {
            openrouter: openrouterUrl,
            chatgpt: chatgptUrls,
            gemini: dev.KUMA_GEMINI_URL ?? GEMINI_URL,
            groq: dev.KUMA_GROQ_URL ?? GROQ_URL,
        },
        sandboxes: false,
        fetchSession: (id) => sync.fetch(id),
        pages,
        openExternal: (url) => shell.openExternal(url),
        changed,
        onEvent: (sessionId, event, seq) =>
            push({ type: "conversation", sessionId, event, seq }),
        onAttention: (session, message) => {
            if (hidden || window?.isFocused()) return;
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
        releases: RELEASES,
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
                // The rest of Kuma needs no account.
                triggers.close();
                sync.close();
                return;
            }
            openWindow();
            triggers.watch();
            sync.watch();
            void remote.connect();
        },
    );

    const sync: SessionSync = new SessionSync({
        store,
        sessions,
        url: gatewayUrl,
        account: () => auth.account(),
        changed,
        ...(dev.KUMA_SYNC_IDLE_MS
            ? { idleMs: Number(dev.KUMA_SYNC_IDLE_MS) }
            : {}),
    });
    sessionsChanged = () => sync.soon();

    const remoteFolder = join(import.meta.dirname, "../remote");
    // Modal's CLI takes seconds, and its figures are some minutes old.
    const remoteUsage = keptFor(5 * 60_000, () =>
        modalUsage(remoteFolder, modalToken(store)),
    );
    /** The server's own sign-in, until the server has it. */
    const forServer = (key: string) => `remote:${key}`;
    const remoteChatGpt: ChatGptAccount = new ChatGptAccount(
        chatgptUrls,
        {
            store: {
                secret: (key) => store.secret(forServer(key)),
                setSecret: (key, value) =>
                    store.setSecret(forServer(key), value),
                setting: (key) => store.setting(forServer(key)),
                setSetting: (key, value) =>
                    store.setSetting(forServer(key), value),
            },
            open: (url) => shell.openExternal(url),
            onChange: () => {
                changed("state");
                void remote.handOver().catch(() => undefined);
            },
            onModels: () => undefined,
        },
        () => accounts.chatgpt.clientId(),
    );
    const remoteState = (): RemoteState => {
        const state = remote.state();
        const providers = PROVIDERS.filter((provider: Provider) => {
            // Claude Code's sign-in stays with the Claude Code of a computer.
            if (provider === "claude") return false;
            if (accounts[provider].state().status !== "ready") return false;
            if (provider === "openrouter") return true;
            if (state.outdated) return false;
            return provider !== "chatgpt" || state.chatgpt.status === "ready";
        });
        const [first] = providers;
        const model =
            !first || first === "openrouter"
                ? FREE_ROUTER
                : accounts[first].firstModel();
        return {
            ...state,
            providers,
            model: remoteModel(store.setting("model"), { providers, model }),
        };
    };
    const remote: Remote = new Remote({
        store,
        changed,
        push,
        account: () => auth.account(),
        gateway: gatewayUrl,
        setup: () => ({
            openrouterKey: accounts.openrouter.key(),
            geminiKey: accounts.gemini.key(),
            groqKey: accounts.groq.key(),
            model: remoteState().model,
            profiles: store.profiles(),
            groups: store.groups(),
            skills: skills.list(),
        }),
        deploy: async (earlier, beforeSwitch) =>
            dev.KUMA_REMOTE
                ? (JSON.parse(dev.KUMA_REMOTE) as ServerAccess)
                : deployServer(
                      remoteFolder,
                      earlier,
                      modalToken(store),
                      beforeSwitch,
                  ),
        // One from the code would put unfinished work on the user's server.
        updates: app.isPackaged,
        delete: async () => {
            if (!dev.KUMA_REMOTE)
                await deleteServer(remoteFolder, modalToken(store));
        },
        usage: () => remoteUsage(modalToken(store)?.id),
        chatgpt: {
            signIn: () => remoteChatGpt.signIn(),
            // One that couldn't be handed over is given up too.
            cancel: () => remoteChatGpt.signOut(),
            state: () => remoteChatGpt.state(),
            secret: () => store.secret(forServer("chatgpt")),
            handedOver: () => remoteChatGpt.handedOver(),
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
        remote: remoteState,
        desktop: {
            pick: async (options) => {
                const { filePaths } = window
                    ? await dialog.showOpenDialog(window, options)
                    : await dialog.showOpenDialog(options);
                return filePaths;
            },
            openExternal: (url) => shell.openExternal(url),
            copy: (text) => clipboard.writeText(text),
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
            browser: {
                attach: (id, number) => {
                    const page = webContents.fromId(number);
                    if (page?.hostWebContents === window?.webContents && page)
                        pages.attach(id, page);
                },
                close: (id) => pages.close(id),
            },
        },
        updates,
        ...(noAuth ? {} : { sync }),
        changed,
    });
    const api = remote.join(local);
    /** What needs a MonsieurTis account. */
    const forUsers = new Set<ApiMethod>(["saveTrigger", "runTrigger"]);
    ipcMain.handle(
        "invoke",
        async (event, method: ApiMethod, args: unknown[]) => {
            if (event.senderFrame !== window?.webContents.mainFrame)
                throw new Error("Not allowed");
            if (!Object.hasOwn(api, method)) throw new Error("Unknown call");
            if (forUsers.has(method) && !noAuth && !auth.user())
                throw new Error("Sign in to MonsieurTis first");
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
    if (noAuth || auth.user()) triggers.watch();
    if (!noAuth && auth.user()) sync.watch();
    void remote.connect();
    changed("state");

    app.on("before-quit", () => {
        quitting = true;
        triggers.close();
        sessions.closeAll();
        terminals.closeAll();
        for (const account of Object.values(accounts)) account.cancel();
        remoteChatGpt.cancel();
        remote.close();
        sync.close();
        void hub.mcp.closeAll();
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
