import { Button } from "@monsieurtis/ui/components/button";
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from "@monsieurtis/ui/components/card";

const MESSAGES = {
    cookies: {
        title: "Cookies are needed",
        text: "Your browser didn't keep the cookie that protects this form. Allow cookies for this site, then try again.",
    },
    expired: {
        title: "This link no longer works",
        text: "It is too old, or was already used. Go back to the app and sign in from there.",
    },
};

/** Instead of a form that can't work. */
export function StoppedCard({
    reason,
    flow,
}: {
    reason: keyof typeof MESSAGES;
    flow: "login" | "registration";
}) {
    const { title, text } = MESSAGES[reason];

    return (
        <Card className="w-full max-w-md">
            <CardHeader>
                <CardTitle>{title}</CardTitle>
                <CardDescription>{text}</CardDescription>
            </CardHeader>
            {reason === "cookies" && (
                <CardContent>
                    <Button asChild className="w-full">
                        {/* Straight to Kratos, which sets the cookie. */}
                        <a href={`/self-service/${flow}/browser`}>Try again</a>
                    </Button>
                </CardContent>
            )}
        </Card>
    );
}
