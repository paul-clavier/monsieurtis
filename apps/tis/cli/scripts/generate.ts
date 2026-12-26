/**
 * Writes the Rust project of the CLI in `generated/`, with Fern's generator, in
 * Docker: `bun run generate`. No Fern account needed.
 */
import { $ } from "bun";
import { cp, mkdir, readdir, rm } from "node:fs/promises";
import { join } from "node:path";

/** Raise it on purpose: its `latest` changes several times a week. */
const GENERATOR = "fernapi/fern-cli-generator";
const GENERATOR_VERSION = "0.72.2";

const ROOT = join(import.meta.dir, "..");
const OUT = join(ROOT, "generated");
const APPS = join(ROOT, "../..");

interface Spec {
    components: {
        securitySchemes: Record<
            string,
            { flows: { authorizationCode: { scopes: Record<string, string> } } }
        >;
    };
}

const config = Bun.YAML.parse(
    await Bun.file(join(ROOT, "fern/sdk-config.yml")).text(),
) as { source: { specs: { id: string }[] } };
const { version: fernVersion } = (await Bun.file(
    join(ROOT, "fern/fern.config.json"),
).json()) as { version: string };

// The build is kept: compiling again then takes seconds.
await mkdir(join(OUT, "cli"), { recursive: true });
for (const name of await readdir(join(OUT, "cli"))) {
    if (name !== "target") {
        await rm(join(OUT, "cli", name), { recursive: true, force: true });
    }
}

// Fern only reads what is next to its config.
await cp(join(ROOT, "fern"), join(OUT, "fern"), { recursive: true });
const scopes = new Set(["openid", "offline_access"]);
for (const { id } of config.source.specs) {
    const text = await Bun.file(
        join(APPS, id, "interfaces/openapi.json"),
    ).text();
    await Bun.write(join(OUT, "fern", `${id}.json`), text);
    const { MonsieurTis } = (JSON.parse(text) as Spec).components
        .securitySchemes;
    for (const scope of Object.keys(
        MonsieurTis!.flows.authorizationCode.scopes,
    )) {
        scopes.add(scope);
    }
}

// `--local` always runs `latest`: make it the version above.
await $`docker pull --quiet ${GENERATOR}:${GENERATOR_VERSION}`.quiet();
await $`docker tag ${GENERATOR}:${GENERATOR_VERSION} ${GENERATOR}:latest`;
await $`bunx fern-api@${fernVersion} generate --target cli --local --force`
    .cwd(OUT)
    .env({
        ...process.env,
        FERN_DISABLE_TELEMETRY: "true",
        FERN_NO_VERSION_REDIRECTION: "true",
    });

const source = join(OUT, "cli/cli/tis");
await cp(join(ROOT, "rust/custom.rs"), join(source, "custom.rs"));
await Bun.write(join(source, "scopes.txt"), [...scopes].join(" ") + "\n");
