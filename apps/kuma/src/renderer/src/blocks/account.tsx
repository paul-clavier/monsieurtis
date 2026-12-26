import { act, useApi } from "#/api";
import { Button } from "@monsieurtis/ui/components/button";
import { Row, Rows, Section } from "./rows";

/** The MonsieurTis account. Kuma works without: only some of it needs one. */
export const AccountSection = () => {
    const { data: state } = useApi("getState");
    if (!state) return null;
    const { user } = state;
    return (
        <Section title="Account">
            {user ? (
                <Rows>
                    <Row
                        name={user.name ?? user.email ?? "MonsieurTis"}
                        detail={user.name && user.email}
                    >
                        <Button
                            size="sm"
                            variant="outline"
                            onClick={() => void act("signOut")}
                        >
                            Sign out
                        </Button>
                    </Row>
                </Rows>
            ) : (
                <SignInRow name="MonsieurTis" />
            )}
        </Section>
    );
};

export const SignInRow = ({ name }: { name: string }) => (
    <Rows>
        <Row
            name={name}
            detail="Routines, webhooks and uploads of sessions need an account. The rest of Kuma doesn't"
        >
            <Button size="sm" onClick={() => void act("signIn")}>
                Sign in
            </Button>
        </Row>
    </Rows>
);
