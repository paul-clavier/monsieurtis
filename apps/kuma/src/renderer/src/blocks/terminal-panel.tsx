import { act, invoke } from "#/api";
import { FitAddon } from "@xterm/addon-fit";
import { Terminal } from "@xterm/xterm";
import "@xterm/xterm/css/xterm.css";
import { useEffect, useRef } from "react";
import { PanelHeader } from "./panel";

/** A colour of the theme, as xterm reads them. */
const colorOf = (name: string): string => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1;
    const context = canvas.getContext("2d")!;
    context.fillStyle = getComputedStyle(
        document.documentElement,
    ).getPropertyValue(name);
    context.fillRect(0, 0, 1, 1);
    const [r, g, b] = context.getImageData(0, 0, 1, 1).data;
    return `rgb(${r}, ${g}, ${b})`;
};

const theme = () => {
    const dark = document.documentElement.classList.contains("dark");
    return {
        background: colorOf("--background"),
        foreground: colorOf("--foreground"),
        cursor: colorOf("--foreground"),
        selectionBackground: dark ? "#ffffff40" : "#00000030",
        // xterm's own are made for a dark background.
        ...(!dark && {
            black: "#24292f",
            red: "#b3261e",
            green: "#116329",
            yellow: "#7d4e00",
            blue: "#0a5cc2",
            magenta: "#8250df",
            cyan: "#1b6f77",
            white: "#57606a",
            brightBlack: "#57606a",
            brightRed: "#a40e26",
            brightGreen: "#1a7f37",
            brightYellow: "#8a5a00",
            brightBlue: "#0969da",
            brightMagenta: "#8250df",
            brightCyan: "#1b7c83",
            brightWhite: "#24292f",
        }),
    };
};

/** The user's shell, in the session's folder. It goes on while it is hidden. */
export const TerminalPanel = ({
    sessionId,
    remote,
    onClose,
}: {
    sessionId: string;
    /** In its sandbox, which may have to start. */
    remote: boolean;
    onClose: () => void;
}) => {
    const box = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const terminal = new Terminal({
            fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
            fontSize: 12,
            cursorBlink: true,
            theme: theme(),
        });
        const fit = new FitAddon();
        terminal.loadAddon(fit);
        terminal.open(box.current!);
        fit.fit();

        let open = true;
        let ready = false;
        /** For the first thing its sandbox says. */
        let waiting = false;
        const start = async () => {
            ready = false;
            const { cols, rows } = terminal;
            if (remote) terminal.write("Starting the sandbox…");
            const opened = await act("openTerminal", sessionId, cols, rows);
            if (!open || !opened.ok) return;
            if (!remote || opened.value) {
                terminal.reset();
                terminal.write(opened.value);
            }
            waiting = remote && !opened.value;
            ready = true;
            // Its panel may have found its size in the meantime.
            if (terminal.cols !== cols || terminal.rows !== rows)
                void invoke(
                    "resizeTerminal",
                    sessionId,
                    terminal.cols,
                    terminal.rows,
                );
            terminal.focus();
        };
        const stop = window.kuma.onPush((message) => {
            if (message.type !== "terminal" || message.sessionId !== sessionId)
                return;
            // What comes before the answer is already in it.
            if (!ready) return;
            if (waiting) terminal.reset();
            waiting = false;
            if (message.data !== null) return terminal.write(message.data);
            terminal.write("\r\n[Ended. Press Return to start again]\r\n");
            ready = false;
        });
        const typed = terminal.onData((data) => {
            if (ready) void invoke("writeTerminal", sessionId, data);
            else if (data === "\r") {
                terminal.reset();
                void start();
            }
        });
        const sized = terminal.onResize(({ cols, rows }) => {
            if (ready) void invoke("resizeTerminal", sessionId, cols, rows);
        });
        const resizing = new ResizeObserver(() => fit.fit());
        resizing.observe(box.current!);
        const themed = new MutationObserver(() => {
            terminal.options.theme = theme();
        });
        themed.observe(document.documentElement, {
            attributes: true,
            attributeFilter: ["class", "data-color"],
        });
        void start();

        return () => {
            open = false;
            stop();
            typed.dispose();
            sized.dispose();
            resizing.disconnect();
            themed.disconnect();
            terminal.dispose();
        };
    }, [sessionId, remote]);

    return (
        <section
            aria-label="Terminal"
            className="flex h-full min-h-0 flex-col bg-background"
        >
            <PanelHeader label="terminal" onClose={onClose}>
                <span className="px-1 text-sm font-medium">Terminal</span>
            </PanelHeader>
            <div className="min-h-0 flex-1 py-2 pl-3">
                <div ref={box} className="h-full [&_textarea]:outline-none" />
            </div>
        </section>
    );
};
