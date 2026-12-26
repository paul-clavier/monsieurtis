import { act } from "#/api";
import { PawLogo } from "#/blocks/paws";
import { Alert, AlertDescription } from "@monsieurtis/ui/components/alert";
import { Button } from "@monsieurtis/ui/components/button";

export const SignInPage = ({ error }: { error: string | null }) => (
    <main className="dark drag flex h-full flex-col items-center justify-center bg-sidebar px-8 text-sidebar-foreground">
        <PawLogo className="size-20 text-paw" />
        <h1 className="mt-5 text-3xl font-semibold tracking-tight">Kuma</h1>
        <Button className="mt-10" onClick={() => void act("signIn")}>
            Sign in with MonsieurTis
        </Button>
        {error && (
            <Alert variant="destructive" className="no-drag mt-6 max-w-md">
                <AlertDescription>{error}</AlertDescription>
            </Alert>
        )}
    </main>
);
