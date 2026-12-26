/** A button on each block of code, to copy it. */
for (const block of document.querySelectorAll("pre")) {
    const text = block.textContent.trim();
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = "Copy";
    button.setAttribute("aria-label", `Copy: ${text}`);
    button.addEventListener("click", () => {
        void navigator.clipboard.writeText(text).then(() => {
            button.textContent = "Copied";
            setTimeout(() => (button.textContent = "Copy"), 1500);
        });
    });
    block.after(button);
    // The block scrolls on its own: the button stays in place.
    const frame = document.createElement("div");
    frame.className = "code";
    block.replaceWith(frame);
    frame.append(block, button);
}

/** Tabs. Each is a link to its panel, so that a panel has an address: /docs#mcp. */
const select = (tab: HTMLElement) => {
    const tabs = tab.parentElement?.querySelectorAll<HTMLElement>("[role=tab]");
    for (const other of tabs ?? []) {
        const selected = other === tab;
        other.setAttribute("aria-selected", String(selected));
        other.tabIndex = selected ? 0 : -1;
        const panel = document.getElementById(
            other.getAttribute("aria-controls") ?? "",
        );
        if (panel) panel.hidden = !selected;
    }
};

const tabOf = (panel: Element | null | undefined) =>
    panel && document.getElementById(`tab-${panel.id}`);

/** The panel in the address, and the one it is in. */
const openAddress = () => {
    let panel = document
        .getElementById(location.hash.slice(1))
        ?.closest("[role=tabpanel]");
    while (panel) {
        const tab = tabOf(panel);
        if (tab) select(tab);
        panel = panel.parentElement?.closest("[role=tabpanel]");
    }
};

for (const list of document.querySelectorAll("[role=tablist]")) {
    const tabs = [...list.querySelectorAll<HTMLElement>("[role=tab]")];
    for (const [index, tab] of tabs.entries()) {
        tab.tabIndex = index === 0 ? 0 : -1;
        const open = (target: HTMLElement) => {
            select(target);
            // Without the jump to the panel that following the link would make.
            history.replaceState(null, "", target.getAttribute("href"));
        };
        tab.addEventListener("click", (event) => {
            if (event.metaKey || event.ctrlKey) return;
            event.preventDefault();
            open(tab);
        });
        tab.addEventListener("keydown", (event) => {
            const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
            const next =
                step && tabs[(index + step + tabs.length) % tabs.length];
            if (!next) return;
            event.preventDefault();
            open(next);
            next.focus();
        });
    }
}
openAddress();
addEventListener("hashchange", openAddress);
