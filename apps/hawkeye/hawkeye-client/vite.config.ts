import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
    resolve: { tsconfigPaths: true },
    plugins: [
        tanstackRouter({ target: "react", autoCodeSplitting: true }),
        viteReact(),
        tailwindcss(),
    ],
    server: {
        port: 3010,
        proxy: {
            "/api": process.env.HAWKEYE_API_URL ?? "http://localhost:8010",
        },
    },
});
