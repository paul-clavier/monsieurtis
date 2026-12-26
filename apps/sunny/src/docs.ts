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
