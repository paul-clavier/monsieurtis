import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";

const SPEC = fileURLToPath(
    new URL("../interfaces/openapi.json", import.meta.url),
);

/** The spec itself, for the tools that read one: `/openapi.json`. */
const publishSpec = (): Plugin => ({
    name: "publish-spec",
    async generateBundle() {
        this.emitFile({
            type: "asset",
            fileName: "openapi.json",
            source: await readFile(SPEC, "utf8"),
        });
    },
});

export default defineConfig({
    plugins: [publishSpec()],
    // Swagger UI alone is over the limit that Vite warns about.
    build: { chunkSizeWarningLimit: 2000 },
    server: {
        proxy: {
            "/api": process.env.LINLIN_API_URL ?? "http://localhost:8000",
        },
    },
});
