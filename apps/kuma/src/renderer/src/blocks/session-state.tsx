import type { Session } from "#shared/types";
import {
    CalendarClockIcon,
    CircleAlertIcon,
    HandIcon,
    WebhookIcon,
} from "lucide-react";
import { ThinkingPaws } from "./paws";

/** Where a session is at, or what started it. */
export const SessionState = ({ session }: { session: Session }) => {
    if (session.status === "running")
        return <ThinkingPaws className="h-4 text-paw" />;
    if (session.status === "waiting")
        return (
            <HandIcon
                role="img"
                aria-label="Needs you"
                className="size-4 text-attention"
            />
        );
    if (session.status === "error")
        return (
            <CircleAlertIcon
                role="img"
                aria-label="Failed"
                className="size-4 text-destructive"
            />
        );
    if (session.unread)
        return (
            <span
                role="img"
                aria-label="Unread"
                className="mx-1 size-2 shrink-0 rounded-full bg-paw"
            />
        );
    if (session.kind === "routine")
        return (
            <CalendarClockIcon
                role="img"
                aria-label="Routine"
                className="size-4 text-muted-foreground"
            />
        );
    if (session.kind === "webhook")
        return (
            <WebhookIcon
                role="img"
                aria-label="Webhook"
                className="size-4 text-muted-foreground"
            />
        );
    return null;
};
