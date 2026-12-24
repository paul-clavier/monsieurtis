import tailwindcss from "@tailwindcss/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig } from "electron-vite";
import { resolve } from "node:path";

const root = import.meta.dirname;
const alias = [
    { find: /^#shared\/(.*)$/, replacement: `${root}/src/shared/$1.ts` },
    { find: /^#\/(.*)$/, replacement: `${root}/src/renderer/src/$1` },
];

/** Not in development, where Vite needs inline scripts and a socket. */
const contentPolicy = {
    name: "kuma-content-policy",
    apply: "build" as const,
    transformIndexHtml: () => [
        {
            tag: "meta",
            injectTo: "head-prepend" as const,
            attrs: {
                "http-equiv": "Content-Security-Policy",
                content:
                    "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; frame-src kuma-artefact:; base-uri 'none'; form-action 'none'",
            },
        },
    ],
};

export default defineConfig({
    main: {
        resolve: { alias },
        build: {
            outDir: "dist/main",
            // Workspace packages ship TypeScript: they have to be bundled.
            externalizeDeps: { exclude: ["@monsieurtis/ory"] },
            rollupOptions: {
                input: {
                    index: resolve(root, "src/main/index.ts"),
                    "kuma-cli": resolve(root, "src/cli/kuma.ts"),
                    "pi-extension": resolve(root, "src/extension/kuma.ts"),
                },
                output: { format: "es", entryFileNames: "[name].js" },
            },
        },
    },
    preload: {
        resolve: { alias },
        build: {
            outDir: "dist/preload",
            rollupOptions: {
                input: resolve(root, "src/preload/index.ts"),
                // A sandboxed preload can only be CommonJS.
                output: { format: "cjs", entryFileNames: "index.cjs" },
            },
        },
    },
    renderer: {
        root: resolve(root, "src/renderer"),
        resolve: { alias },
        plugins: [viteReact(), tailwindcss(), contentPolicy],
        build: {
            outDir: resolve(root, "dist/renderer"),
            rollupOptions: { input: resolve(root, "src/renderer/index.html") },
        },
    },
});
