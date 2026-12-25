/**
 * What a sandbox and Kuma's server say to each other, on the one connection
 * the sandbox opens. Bytes travel as base64.
 */

/** Stand for the address and the pass the runner makes up for its own Pi. */
export const BRIDGE_URL = "http://bridge.kuma.invalid";
export const BRIDGE_TOKEN = "kuma-bridge-token";

export const SANDBOX = {
    pi: "/kuma/pi",
    sessions: "/kuma/sessions",
    extension: "/kuma/pi-extension.js",
    work: "/work",
    attachments: "/work/attachments",
    home: "/home/agent",
};

/** What the user's window asks about the session's folder. */
export type Task =
    | { name: "workspace" }
    | { name: "diff"; path: string }
    | { name: "file"; path: string };

export type ToSandbox =
    | {
          type: "start";
          args: string[];
          env: Record<string, string>;
          /** Written before Pi starts, by path. */
          files: Record<string, string>;
      }
    | { type: "input"; text: string }
    /** Pi only: the sandbox ends with its connection. */
    | { type: "stop" }
    /** Files that the user gave, by name. */
    | { type: "attach"; files: Record<string, string> }
    | { type: "terminal"; columns: number; rows: number }
    | { type: "terminal-input"; data: string }
    | { type: "terminal-size"; columns: number; rows: number }
    | { type: "terminal-end" }
    | { type: "task"; id: number; task: Task }
    | {
          type: "answer";
          id: number;
          status: number;
          headers: Record<string, string>;
      }
    | { type: "answer-data"; id: number; data: string }
    /** `failed`: the answer was cut short. */
    | { type: "answer-end"; id: number; failed?: boolean };

export type FromSandbox =
    | { type: "output"; data: string }
    | { type: "errors"; text: string }
    /** A part of the conversation's file. At 0, it starts again. */
    | { type: "session"; name: string; at: number; data: string }
    | { type: "ask"; id: number; path: string; body: string }
    | { type: "ask-cancel"; id: number }
    /** Pi has ended. */
    | { type: "exit"; reason: string | null }
    /** Null once the shell has ended. */
    | { type: "terminal"; data: string | null }
    | { type: "task-end"; id: number; result?: unknown; error?: string };

/** Modal carries 2 MiB in one message at most. */
const PIECE = 1024 * 1024;

/** A message, in pieces: "+" starts those that others follow, "." the last. */
export const pieces = (message: ToSandbox | FromSandbox): string[] => {
    const text = JSON.stringify(message);
    const all: string[] = [];
    for (let at = 0; at < text.length; at += PIECE)
        all.push(
            (at + PIECE < text.length ? "+" : ".") + text.slice(at, at + PIECE),
        );
    return all;
};

/** Puts messages together again from their pieces. */
export const assemble = <T extends ToSandbox | FromSandbox>(
    onMessage: (message: T) => void,
): ((piece: string) => void) => {
    let kept: string[] = [];
    return (piece) => {
        kept.push(piece.slice(1));
        if (piece.startsWith("+")) return;
        const text = kept.join("");
        kept = [];
        onMessage(JSON.parse(text) as T);
    };
};
