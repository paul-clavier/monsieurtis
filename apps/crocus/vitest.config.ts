import { defineConfig } from "vitest/config";

// Apart from vite.config.ts: the server's logic is tested without the app.
export default defineConfig({
    test: { environment: "node", include: ["src/**/*.spec.ts"] },
});
