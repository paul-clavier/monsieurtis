import { act } from "#/api";
import type { Approval } from "#shared/types";
import { Button } from "@monsieurtis/ui/components/button";
import {
    Card,
    CardContent,
    CardFooter,
    CardHeader,
    CardTitle,
} from "@monsieurtis/ui/components/card";
import { HandIcon } from "lucide-react";

export const ApprovalCard = ({ approval }: { approval: Approval }) => {
    const answer = (value: "once" | "session" | "deny") =>
        void act("answerApproval", approval.id, value);
    return (
        <Card className="gap-3 border-attention/60 py-4 shadow-none">
            <CardHeader className="px-4">
                <CardTitle className="flex items-center gap-2 text-sm">
                    <HandIcon
                        role="img"
                        aria-label="Needs you"
                        className="size-4 shrink-0 text-attention"
                    />
                    {approval.title}
                </CardTitle>
            </CardHeader>
            {approval.detail && (
                <CardContent className="px-4">
                    <pre className="selectable max-h-60 overflow-auto rounded-md bg-muted p-3 font-mono text-xs whitespace-pre-wrap">
                        {approval.detail}
                    </pre>
                </CardContent>
            )}
            <CardFooter className="gap-2 px-4">
                <Button size="sm" onClick={() => answer("once")}>
                    Allow
                </Button>
                <Button
                    size="sm"
                    variant="outline"
                    onClick={() => answer("session")}
                >
                    Allow for this session
                </Button>
                <Button
                    size="sm"
                    variant="ghost"
                    className="ml-auto"
                    onClick={() => answer("deny")}
                >
                    Decline
                </Button>
            </CardFooter>
        </Card>
    );
};
