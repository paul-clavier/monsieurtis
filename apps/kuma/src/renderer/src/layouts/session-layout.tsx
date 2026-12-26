import { BrowserPanel } from "#/blocks/browser-panel";
import { SideChatPanel } from "#/blocks/side-chat-panel";
import { TerminalPanel } from "#/blocks/terminal-panel";
import type { Panels } from "#/hooks/use-panels";
import type { PanelName } from "#shared/api";
import {
    ResizableHandle,
    ResizablePanel,
    ResizablePanelGroup,
} from "@monsieurtis/ui/components/resizable";
import type { ReactNode } from "react";

/** The session, the terminal under it, the side chat and the browser beside it. */
export const SessionLayout = ({
    panels,
    sessionId,
    remote,
    onClose,
    children,
}: {
    panels: Panels;
    sessionId: string;
    remote: boolean;
    onClose: (name: PanelName) => void;
    children: ReactNode;
}) => {
    const beside = panels["side-chat"] || panels.browser;
    return (
        <ResizablePanelGroup orientation="horizontal">
            <ResizablePanel id="main" minSize="320px">
                <ResizablePanelGroup orientation="vertical">
                    <ResizablePanel id="session" minSize="240px">
                        {children}
                    </ResizablePanel>
                    {panels.terminal && (
                        <>
                            <ResizableHandle />
                            <ResizablePanel
                                id="terminal"
                                defaultSize="35%"
                                minSize="100px"
                            >
                                <TerminalPanel
                                    sessionId={sessionId}
                                    remote={remote}
                                    onClose={() => onClose("terminal")}
                                />
                            </ResizablePanel>
                        </>
                    )}
                </ResizablePanelGroup>
            </ResizablePanel>
            {beside && (
                <>
                    <ResizableHandle />
                    <ResizablePanel
                        id="beside"
                        defaultSize="42%"
                        minSize="260px"
                    >
                        <ResizablePanelGroup orientation="vertical">
                            {panels.browser && (
                                <ResizablePanel id="browser" minSize="160px">
                                    <BrowserPanel
                                        sessionId={sessionId}
                                        onClose={() => onClose("browser")}
                                    />
                                </ResizablePanel>
                            )}
                            {panels.browser && panels["side-chat"] && (
                                <ResizableHandle />
                            )}
                            {panels["side-chat"] && (
                                <ResizablePanel id="side-chat" minSize="160px">
                                    <SideChatPanel
                                        sessionId={sessionId}
                                        onClose={() => onClose("side-chat")}
                                    />
                                </ResizablePanel>
                            )}
                        </ResizablePanelGroup>
                    </ResizablePanel>
                </>
            )}
        </ResizablePanelGroup>
    );
};
