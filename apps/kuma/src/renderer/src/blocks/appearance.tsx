import type { Color, Theme } from "#/utils/theme";
import { COLORS, setColor, setTheme, THEMES, useLook } from "#/utils/theme";
import { Button } from "@monsieurtis/ui/components/button";
import { cn } from "@monsieurtis/ui/lib/utils";
import { CheckIcon } from "lucide-react";
import { Row, Rows, Section } from "./rows";

export const Appearance = () => {
    const { theme, dark, color } = useLook();
    return (
        <Section title="Appearance">
            <Rows>
                <Row name="Theme">
                    <div role="group" aria-label="Theme" className="flex gap-1">
                        {Object.entries(THEMES).map(([id, name]) => (
                            <Button
                                key={id}
                                size="sm"
                                variant={id === theme ? "default" : "ghost"}
                                aria-pressed={id === theme}
                                onClick={() => setTheme(id as Theme)}
                            >
                                {name}
                            </Button>
                        ))}
                    </div>
                </Row>
                <Row
                    name="Color"
                    detail={`${COLORS[color].name}, for the ${dark ? "dark" : "light"} theme`}
                >
                    <div role="group" aria-label="Color" className="flex gap-2">
                        {Object.entries(COLORS).map(
                            ([id, { name, swatch }]) => (
                                <button
                                    key={id}
                                    type="button"
                                    title={name}
                                    aria-label={name}
                                    aria-pressed={id === color}
                                    className={cn(
                                        "flex size-7 items-center justify-center rounded-full text-black outline-none ring-offset-2 ring-offset-card focus-visible:ring-2 focus-visible:ring-ring",
                                        id === color &&
                                            "ring-2 ring-foreground",
                                    )}
                                    style={{ background: swatch }}
                                    onClick={() => setColor(id as Color)}
                                >
                                    {id === color && (
                                        <CheckIcon className="size-4" />
                                    )}
                                </button>
                            ),
                        )}
                    </div>
                </Row>
            </Rows>
        </Section>
    );
};
