const command = document.querySelector("#command");
const button = document.querySelector<HTMLButtonElement>("#copy");

button?.addEventListener("click", () => {
    const text = command?.textContent.replace(/\s+/g, " ").trim() ?? "";
    void navigator.clipboard.writeText(text).then(() => {
        button.textContent = "Copied";
        setTimeout(() => (button.textContent = "Copy"), 2000);
    });
});
