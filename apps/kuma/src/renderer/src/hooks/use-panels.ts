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

/** Which panels are open next to a session: kept for each one. */
export const usePanels = (id: string) => {
    const [panels, setPanels] = useState<Panels>(() => ({
        ...CLOSED,
        environment: window.innerWidth >= WIDE,
        ...(JSON.parse(
            localStorage.getItem(key(id)) ?? "{}",
        ) as Partial<Panels>),
    }));

    const toggle = (name: PanelName) => {
        const next = { ...panels, [name]: !panels[name] };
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
            }),
        [],
    );
    return { panels, toggle };
};
