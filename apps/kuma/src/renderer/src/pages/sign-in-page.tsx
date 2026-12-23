import { act } from "#/api";
import { Alert, AlertDescription } from "@monsieurtis/ui/components/alert";
import { Button } from "@monsieurtis/ui/components/button";

export const SignInPage = ({ error }: { error: string | null }) => (
    <main className="drag flex h-full flex-col items-center justify-center gap-6">
        <h1 className="text-3xl font-semibold">Kuma</h1>
        <Button onClick={() => void act("signIn")}>
            Sign in with MonsieurTis
        </Button>
        {error && (
            <Alert variant="destructive" className="no-drag max-w-md">
                <AlertDescription>{error}</AlertDescription>
            </Alert>
        )}
    </main>
);
