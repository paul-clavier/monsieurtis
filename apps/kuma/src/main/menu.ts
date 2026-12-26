import type { Command } from "#shared/api";
import type { MenuItemConstructorOptions } from "electron";
import { Menu } from "electron";

/** The menu bar, which is also where the keyboard shortcuts are declared. */
export const createMenu = (send: (command: Command) => void) => {
    const item = (
        label: string,
        accelerator: string,
        command: Command,
    ): MenuItemConstructorOptions => ({
        label,
        accelerator,
        click: () => send(command),
    });
    const separator: MenuItemConstructorOptions = { type: "separator" };
    const settings = item("Settings…", "CmdOrCtrl+,", "settings");
    const mac = process.platform === "darwin";
    Menu.setApplicationMenu(
        Menu.buildFromTemplate([
            ...(mac
                ? [
                      {
                          label: "Kuma",
                          submenu: [
                              { role: "about" as const },
                              separator,
                              settings,
                              separator,
                              { role: "hide" as const },
                              { role: "hideOthers" as const },
                              { role: "unhide" as const },
                              separator,
                              { role: "quit" as const },
                          ],
                      },
                  ]
                : []),
            {
                label: "File",
                submenu: [
                    item("New Session", "CmdOrCtrl+N", "new-session"),
                    item("Search…", "CmdOrCtrl+K", "search"),
                    separator,
                    ...(mac ? [] : [settings, separator]),
                    { role: "close" },
                ],
            },
            { role: "editMenu" },
            {
                label: "View",
                submenu: [
                    item("Toggle Sidebar", "CmdOrCtrl+B", "toggle-sidebar"),
                    item("Back", "CmdOrCtrl+[", "back"),
                    item("Forward", "CmdOrCtrl+]", "forward"),
                    item("Next Session", "CmdOrCtrl+Shift+]", "next-session"),
                    item(
                        "Previous Session",
                        "CmdOrCtrl+Shift+[",
                        "previous-session",
                    ),
                    separator,
                    item(
                        "Environment",
                        "CmdOrCtrl+Shift+E",
                        "toggle-environment",
                    ),
                    item("Side Chat", "CmdOrCtrl+;", "toggle-side-chat"),
                    item("Terminal", "CmdOrCtrl+J", "toggle-terminal"),
                    item("Browser", "CmdOrCtrl+Shift+B", "toggle-browser"),
                    separator,
                    { role: "resetZoom" },
                    { role: "zoomIn" },
                    { role: "zoomOut" },
                    { role: "togglefullscreen" },
                    { role: "toggleDevTools" },
                ],
            },
            { role: "windowMenu" },
        ]),
    );
};
