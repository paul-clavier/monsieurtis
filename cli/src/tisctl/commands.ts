import { parseArgs } from "node:util";
import type { Command } from "../command";
import { paint } from "../utils/log";
import { age, duration, logLine, parseDuration, table } from "./format";
import * as google from "./google";
import { CtlError, shortName } from "./google";

const good = (text: string) => paint("green", text);
const bad = (text: string) => paint("red", text);

/** The commit an image was built from. */
const versionOf = (image: string | undefined): string => {
    const tag = image?.split("@")[0]?.split(":")[1] ?? "-";
    return /^[0-9a-f]{40}$/.test(tag) ? tag.slice(0, 7) : tag;
};

const readiness = (condition: google.Condition | undefined): string => {
    if (condition?.state === "CONDITION_SUCCEEDED") return good("Ready");
    if (condition?.state === "CONDITION_FAILED") return bad("Failed");
    return paint("yellow", "Deploying");
};

const byName = (a: { name: string }, b: { name: string }) =>
    a.name.localeCompare(b.name);

const showServices = async () => {
    const [services, instances] = await Promise.all([
        google.services(),
        // Only one column: the others are worth showing without it.
        google.instances().catch(() => null),
    ]);
    return table(
        ["SERVICE", "STATUS", "RUNNING", "MAX", "VERSION", "DEPLOYED"],
        services.sort(byName).map(({ name, template, ...service }) => {
            const running = instances?.get(shortName(name)) ?? 0;
            return [
                shortName(name),
                readiness(service.terminalCondition),
                instances
                    ? running > 0
                        ? String(running)
                        : paint("dim", "asleep")
                    : "?",
                String(template.scaling?.maxInstanceCount ?? "-"),
                versionOf(template.containers[0]?.image),
                age(service.updateTime),
            ];
        }),
    );
};

const outcome = (last: google.Job["latestCreatedExecution"]): string => {
    if (!last) return paint("dim", "Never ran");
    if (last.completionStatus === "EXECUTION_SUCCEEDED")
        return good("Succeeded");
    if (!last.completionTime) return paint("yellow", "Running");
    return bad(
        last.completionStatus === "EXECUTION_CANCELLED"
            ? "Cancelled"
            : "Failed",
    );
};

const showJobs = async () =>
    table(
        ["JOB", "LAST RUN", "WHEN", "TOOK"],
        (await google.jobs())
            .sort(byName)
            .map(({ name, latestCreatedExecution: last }) => [
                shortName(name),
                outcome(last),
                age(last?.createTime),
                last?.completionTime
                    ? duration(
                          Date.parse(last.completionTime) -
                              Date.parse(last.createTime),
                      )
                    : "-",
            ]),
    );

const showSchedules = async () =>
    table(
        ["SCHEDULE", "STATUS", "CRON", "LAST", "NEXT"],
        (await google.schedules())
            .sort(byName)
            .map((schedule) => [
                shortName(schedule.name),
                schedule.state !== "ENABLED"
                    ? paint("yellow", "Paused")
                    : schedule.lastAttemptTime && schedule.status?.code
                      ? bad("Failed")
                      : good("Enabled"),
                `${schedule.schedule} ${schedule.timeZone.replace("Etc/", "")}`,
                age(schedule.lastAttemptTime),
                schedule.scheduleTime
                    ? `in ${duration(Date.parse(schedule.scheduleTime) - Date.now())}`
                    : "-",
            ]),
    );

const KINDS = [
    { names: ["services", "service", "svc"], show: showServices },
    { names: ["jobs", "job"], show: showJobs },
    { names: ["schedules", "schedule", "cron"], show: showSchedules },
];

const get: Command = {
    name: "get",
    description: "What is there and how it goes: get [services|jobs|schedules]",
    run: async ([kind]) => {
        const kinds = kind
            ? KINDS.filter(({ names }) => names.includes(kind))
            : KINDS;
        if (kinds.length === 0)
            throw new CtlError(
                `no such thing as "${kind}": services, jobs or schedules`,
            );
        const tables = await Promise.all(kinds.map(({ show }) => show()));
        console.log(tables.join("\n\n"));
        return 0;
    },
};

type Found =
    | { kind: "service"; name: string; item: google.Service }
    | { kind: "job"; name: string; item: google.Job };

/** A service or a job by its name, or by its app's: `linlin` → `linlin-server`. */
const find = async (wanted: string | undefined): Promise<Found> => {
    const [services, jobs] = await Promise.all([
        google.services(),
        google.jobs(),
    ]);
    const all: Found[] = [
        ...services.map((item) => ({
            kind: "service" as const,
            name: shortName(item.name),
            item,
        })),
        ...jobs.map((item) => ({
            kind: "job" as const,
            name: shortName(item.name),
            item,
        })),
    ];
    if (!wanted)
        throw new CtlError(
            `which one? ${all.map(({ name }) => name).join(", ")}`,
        );
    const exact = all.find(({ name }) => name === wanted);
    if (exact) return exact;
    const close = all.filter(
        ({ kind, name }) => kind === "service" && name.startsWith(`${wanted}-`),
    );
    if (close.length === 1) return close[0]!;
    throw new CtlError(
        `no "${wanted}". There is: ${all.map(({ name }) => name).join(", ")}`,
    );
};

const consoleUrl = ({ kind, name }: Found) =>
    kind === "service"
        ? `https://console.cloud.google.com/run/detail/${google.REGION}/${name}/observability/metrics?project=${google.PROJECT}`
        : `https://console.cloud.google.com/run/jobs/details/${google.REGION}/${name}/executions?project=${google.PROJECT}`;

const describe: Command = {
    name: "describe",
    description: "Everything about one: describe <name>",
    run: async ([wanted]) => {
        const found = await find(wanted);
        const { kind, name, item } = found;
        const containers =
            kind === "service"
                ? item.template.containers
                : item.template.template.containers;
        const lines = [
            ["Name", name],
            ["Kind", kind],
            ["Status", readiness(item.terminalCondition)],
            ...(item.terminalCondition?.message
                ? [["", item.terminalCondition.message]]
                : []),
            [
                "Deployed",
                `${age(item.updateTime)} ago, by ${item.lastModifier?.split("@")[0] ?? "?"}`,
            ],
            ...(kind === "service"
                ? [
                      ["Revision", shortName(item.latestReadyRevision ?? "-")],
                      ["Address", item.urls?.[0] ?? "-"],
                      [
                          "Copies",
                          `${item.template.scaling?.minInstanceCount ?? 0} to ${item.template.scaling?.maxInstanceCount ?? "?"}`,
                      ],
                  ]
                : []),
            ["Console", consoleUrl(found)],
        ];
        for (const [label, value] of lines)
            console.log(`${paint("dim", (label ?? "").padEnd(10))}${value}`);
        console.log(
            `\n${table(
                ["CONTAINER", "IMAGE", "VERSION", "CPU", "MEMORY"],
                containers.map((container) => [
                    container.name ?? name,
                    shortName(container.image).split(/[:@]/)[0]!,
                    versionOf(shortName(container.image)),
                    container.resources?.limits?.cpu ?? "-",
                    container.resources?.limits?.memory ?? "-",
                ]),
            )}`,
        );
        if (kind === "job")
            console.log(
                `\n${table(
                    ["RUN", "RESULT", "WHEN"],
                    (await google.executions(name)).map((run) => [
                        shortName(run.name),
                        run.failedCount
                            ? bad("Failed")
                            : run.completionTime
                              ? good("Succeeded")
                              : paint("yellow", "Running"),
                        age(run.createTime),
                    ]),
                )}`,
            );
        return 0;
    },
};

/** Entries can reach Google's logs this late, in any order. */
const LATE_MS = 30_000;
const POLL_MS = 3000;

const logs: Command = {
    name: "logs",
    description:
        "Its logs: logs <name> [-f] [--since 1h] [--tail 100] [--errors]",
    run: async (args) => {
        const { values, positionals } = parseArgs({
            args,
            allowPositionals: true,
            options: {
                follow: { type: "boolean", short: "f" },
                since: { type: "string", default: "1h" },
                tail: { type: "string", default: "100" },
                errors: { type: "boolean" },
            },
        });
        const since = parseDuration(values.since);
        if (since === null)
            throw new CtlError(`--since "${values.since}": use 30m, 6h or 2d`);
        const tail = Number(values.tail);
        if (!Number.isInteger(tail) || tail < 1 || tail > 1000)
            throw new CtlError("--tail goes from 1 to 1000");

        const { kind, name } = await find(positionals[0]);
        const filter = [
            kind === "service"
                ? `resource.type="cloud_run_revision" resource.labels.service_name="${name}"`
                : `resource.type="cloud_run_job" resource.labels.job_name="${name}"`,
            ...(values.errors ? ["severity>=ERROR"] : []),
        ].join(" ");
        const from = (time: number) =>
            `${filter} timestamp>="${new Date(time).toISOString()}"`;

        const seen = new Set<string>();
        const show = (entries: google.LogEntry[]) => {
            for (const entry of entries) {
                if (seen.has(entry.insertId)) continue;
                seen.add(entry.insertId);
                console.log(logLine(entry));
            }
        };
        const started = Date.now();
        show(await google.logs(from(started - since), tail));
        if (seen.size === 0)
            console.error(paint("dim", `Nothing in the last ${values.since}.`));
        // Until Ctrl+C. The first look may have left older ones out: not again.
        while (values.follow) {
            await Bun.sleep(POLL_MS);
            const start = Math.max(started, Date.now() - LATE_MS);
            show(await google.logs(from(start), 1000));
        }
        return 0;
    },
};

const run: Command = {
    name: "run",
    description: "Run a job now, and wait for it: run <job>",
    run: async ([wanted]) => {
        const { kind, name } = await find(wanted);
        if (kind !== "job")
            throw new CtlError(`${name} is a service, not a job`);
        const id = await google.runJob(name);
        console.log(`${id} started`);
        for (;;) {
            await Bun.sleep(POLL_MS);
            const now = await google.execution(name, id);
            if (!now.completionTime) continue;
            const ok = !now.failedCount && Boolean(now.succeededCount);
            console.log(
                `${ok ? good("Succeeded") : bad("Failed")} in ${duration(Date.parse(now.completionTime) - Date.parse(now.createTime))}`,
            );
            if (!ok) console.log(`See: tisctl logs ${name}`);
            return ok ? 0 : 1;
        }
    },
};

export const COMMANDS: Command[] = [get, describe, logs, run];
