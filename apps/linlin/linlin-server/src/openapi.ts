/** Writes the OpenAPI spec: `bun run openapi`. */
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { renderOpenApiFile } from "./presentation/openapi/openapi.file";

const FILE = join(process.cwd(), "../interfaces/openapi.json");

renderOpenApiFile()
    .then((spec) => writeFile(FILE, spec))
    .then(() => process.exit(0))
    .catch((error) => {
        console.error(error);
        process.exit(1);
    });
