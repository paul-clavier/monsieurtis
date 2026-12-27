import { NestFactory } from "@nestjs/core";
import { parseArgs } from "node:util";
import "reflect-metadata";
import { FIRST_SEASON } from "./domain/source/source-file";
import { PipelineModule } from "./pipeline.module";
import {
    PipelineTask,
    type Step,
    STEPS,
} from "./presentation/task/pipeline.task";

const USAGE = `bun run pipeline [--steps ${STEPS.join(",")}] [--from ${FIRST_SEASON}] [--to <season>]
       bun run pipeline --recent: the last two seasons`;

function readArguments() {
    const { values } = parseArgs({
        options: {
            steps: { type: "string", default: STEPS.join(",") },
            from: { type: "string", default: String(FIRST_SEASON) },
            to: { type: "string" },
            recent: { type: "boolean", default: false },
        },
    });
    const today = new Date().toISOString().slice(0, 10);
    const currentSeason = Number(today.slice(0, 4));
    const steps = values.steps.split(",") as Step[];
    const from = values.recent ? currentSeason - 1 : Number(values.from);
    const to = Number(values.to ?? currentSeason);
    if (
        steps.some((step) => !STEPS.includes(step)) ||
        !(from >= FIRST_SEASON && from <= to && to <= currentSeason)
    ) {
        throw new Error(`Usage: ${USAGE}`);
    }
    return { steps, seasons: { from, to, today } };
}

async function bootstrap() {
    const { steps, seasons } = readArguments();
    const app = await NestFactory.createApplicationContext(PipelineModule, {
        logger: ["log", "warn", "error"],
    });
    try {
        await app.get(PipelineTask).run(steps, seasons);
    } finally {
        await app.close();
    }
}
bootstrap().catch((error) => {
    console.error(error);
    process.exit(1);
});
