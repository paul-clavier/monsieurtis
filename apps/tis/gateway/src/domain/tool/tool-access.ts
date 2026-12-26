import type { Caller, Tool } from "./tool.entity";

/**
 * Whether to show a tool. The app decides in the end: this spares the model
 * the tools it would be refused.
 */
export const canUse = (
    { apps, scopes }: Caller,
    { app, scope }: Pick<Tool, "app" | "scope">,
): boolean => apps.has(app.id) && scopes.includes(scope);
