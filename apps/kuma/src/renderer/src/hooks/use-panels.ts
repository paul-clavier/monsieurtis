import type { PanelName } from "#shared/api";
import { useEffect, useEffectEvent, useState } from "react";

export type Panels = Record<PanelName, boolean>;

/** A narrow window keeps its room for the session. */
const WIDE = 1100;
const CLOSED: Panels = {
    environment: false,
    "side-chat": false,
    terminal: false,
    browser: false,
};
const key = (id: string) => `panels:${id}`;

/** For a session that may not be on the screen: it is open when it is. */
export const keepPanelOpen = (id: string, name: PanelName) => {
    const kept = JSON.parse(
        localStorage.getItem(key(id)) ?? "{}",
    ) as Partial<Panels>;
    localStorage.setItem(key(id), JSON.stringify({ ...kept, [name]: true }));
};

/** Which panels are open next to a session: kept for each one. */
export const usePanels = (id: string, remote: boolean) => {
    const [panels, setPanels] = useState<Panels>(() => ({
        ...CLOSED,
        environment: window.innerWidth >= WIDE,
        ...(JSON.parse(
            localStorage.getItem(key(id)) ?? "{}",
        ) as Partial<Panels>),
    }));

    /** A remote one starts a sandbox, which is paid for: only when asked. */
    const [asked, setAsked] = useState(false);
    const shown = {
        ...panels,
        terminal: panels.terminal && (!remote || asked),
    };

    const toggle = (name: PanelName) => {
        if (name === "terminal") setAsked(true);
        const next = { ...panels, [name]: !shown[name] };
        setPanels(next);
        localStorage.setItem(key(id), JSON.stringify(next));
    };
    const onCommand = useEffectEvent((command: string) => {
        const name = /^toggle-(environment|side-chat|terminal|browser)$/.exec(
            command,
        )?.[1];
        if (name) toggle(name as PanelName);
    });
    useEffect(
        () =>
            window.kuma.onPush((message) => {
                if (message.type === "command") onCommand(message.command);
                // An agent opened a page.
                if (
                    message.type === "browser" &&
                    message.open &&
                    message.sessionId === id
                )
                    setPanels((now) => ({ ...now, browser: true }));
            }),
        [id],
    );
    return { panels: shown, toggle };
};
