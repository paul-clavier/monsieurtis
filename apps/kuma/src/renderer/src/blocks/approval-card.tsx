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
import { cn } from "@monsieurtis/ui/lib/utils";
import { CheckIcon, HandIcon, MessageCircleQuestionIcon } from "lucide-react";
import { useState } from "react";
import { DiffView } from "./diff-view";

/** Characters that show a text in another order than it runs, or not at all. */
const HIDDEN = /(?![\n\t])[\p{Cc}\p{Cf}\u115F\u1160\u2800\u3164\uFFA0]/gu;

const plain = (text: string) =>
    text.replace(HIDDEN, (c) => `\\u{${c.codePointAt(0)!.toString(16)}}`);

export const ApprovalCard = ({ approval }: { approval: Approval }) => {
    const answer = (value: "once" | "session" | "deny") =>
        void act("answerApproval", approval.id, value);
    const detail = plain(approval.detail);
    return (
        <Card className="gap-3 border-attention/60 py-4 shadow-none">
            <CardHeader className="px-4">
                <CardTitle className="flex items-center gap-2 text-sm">
                    <HandIcon
                        role="img"
                        aria-label="Needs you"
                        className="size-4 shrink-0 text-attention"
                    />
                    {plain(approval.title)}
                </CardTitle>
            </CardHeader>
            {approval.detail && (
                <CardContent className="px-4">
                    {approval.diff ? (
                        <DiffView text={detail} className="max-h-80" />
                    ) : (
                        <pre className="selectable max-h-60 overflow-auto rounded-md bg-muted p-3 font-mono text-xs break-all whitespace-pre-wrap">
                            {detail}
                        </pre>
                    )}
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

/** What the agent asks. A message written instead answers it too. */
export const QuestionCard = ({ approval }: { approval: Approval }) => {
    const { options, multiple } = approval.question!;
    const [chosen, setChosen] = useState<string[]>([]);
    const answer = (labels: string[]) =>
        void act("answerQuestion", approval.id, labels.join(", "));
    const choose = (label: string) => {
        if (!multiple) return answer([label]);
        setChosen((current) =>
            current.includes(label)
                ? current.filter((l) => l !== label)
                : [...current, label],
        );
    };
    return (
        <Card className="gap-3 border-attention/60 py-4 shadow-none">
            <CardHeader className="px-4">
                <CardTitle className="flex items-start gap-2 text-sm/relaxed">
                    <MessageCircleQuestionIcon
                        role="img"
                        aria-label="Question"
                        className="mt-1 size-4 shrink-0 text-attention"
                    />
                    <span className="selectable whitespace-pre-wrap">
                        {plain(approval.title)}
                    </span>
                </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-1.5 px-4">
                {options.map(({ label, description }) => {
                    const on = chosen.includes(label);
                    return (
                        <button
                            key={label}
                            type="button"
                            aria-pressed={multiple ? on : undefined}
                            className={cn(
                                "flex items-center gap-3 rounded-lg border px-3 py-2 text-left text-sm outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring",
                                on && "border-primary bg-accent",
                            )}
                            onClick={() => choose(label)}
                        >
                            <span className="min-w-0 flex-1">
                                <span className="font-medium">{label}</span>
                                {description && (
                                    <span className="block text-xs text-muted-foreground">
                                        {description}
                                    </span>
                                )}
                            </span>
                            {on && <CheckIcon className="size-4 shrink-0" />}
                        </button>
                    );
                })}
            </CardContent>
            <CardFooter className="gap-2 px-4">
                {multiple && (
                    <Button
                        size="sm"
                        disabled={chosen.length === 0}
                        onClick={() => answer(chosen)}
                    >
                        Answer
                    </Button>
                )}
                <span className="text-xs text-muted-foreground">
                    Or write your own answer below
                </span>
                <Button
                    size="sm"
                    variant="ghost"
                    className="ml-auto"
                    onClick={() =>
                        void act("answerApproval", approval.id, "deny")
                    }
                >
                    Skip
                </Button>
            </CardFooter>
        </Card>
    );
};
