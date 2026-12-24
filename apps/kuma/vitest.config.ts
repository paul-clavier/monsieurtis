import { defineConfig } from "vitest/config";

export default defineConfig({
    resolve: {
        alias: [
            {
                find: /^#shared\/(.*)$/,
                replacement: `${import.meta.dirname}/src/shared/$1.ts`,
            },
        ],
    },
    test: { include: ["src/**/*.spec.ts"] },
});
