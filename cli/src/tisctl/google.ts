/** Google's APIs, called as whoever is signed in to `gcloud`. */

export const PROJECT = "monsieurtis-498621";
export const REGION = "europe-west1";
const LOCATION = `projects/${PROJECT}/locations/${REGION}`;

/** An error to show as it is, without a stack. */
export class CtlError extends Error {}

let token: string | null = null;

const signIn = async (): Promise<string> => {
    if (!Bun.which("gcloud"))
        throw new CtlError("gcloud isn't installed: run `mise install`");
    const proc = Bun.spawn(["gcloud", "auth", "print-access-token"], {
        stdout: "pipe",
        stderr: "ignore",
    });
    const output = (await new Response(proc.stdout).text()).trim();
    if ((await proc.exited) !== 0 || !output)
        throw new CtlError("not signed in to Google: run `gcloud auth login`");
    return output;
};

const call = async <T>(
    url: string,
    body?: unknown,
    retried = false,
): Promise<T> => {
    token ??= await signIn();
    const response = await fetch(url, {
        method: body === undefined ? "GET" : "POST",
        headers: {
            authorization: `Bearer ${token}`,
            "content-type": "application/json",
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(30_000),
    });
    // A token lasts an hour, `logs -f` can last longer.
    if (response.status === 401 && !retried) {
        token = null;
        return call(url, body, true);
    }
    const json = (await response.json().catch(() => ({}))) as T & {
        error?: { message?: string };
    };
    if (!response.ok)
        throw new CtlError(
            `Google answered ${response.status}: ${json.error?.message ?? url}`,
        );
    return json;
};

const list = async <T>(url: string, key: string): Promise<T[]> => {
    const items: T[] = [];
    let page = "";
    do {
        const answer = await call<Record<string, unknown>>(
            `${url}?pageToken=${encodeURIComponent(page)}`,
        );
        items.push(...((answer[key] as T[] | undefined) ?? []));
        page = (answer.nextPageToken as string | undefined) ?? "";
    } while (page);
    return items;
};

export interface Condition {
    type: string;
    state: string;
    message?: string;
}

interface Container {
    name?: string;
    image: string;
    resources?: { limits?: Record<string, string> };
}

interface Workload {
    name: string;
    updateTime: string;
    lastModifier?: string;
    terminalCondition?: Condition;
}

export interface Service extends Workload {
    urls?: string[];
    latestReadyRevision?: string;
    template: {
        containers: Container[];
        scaling?: { minInstanceCount?: number; maxInstanceCount?: number };
    };
}

export interface Job extends Workload {
    template: { template: { containers: Container[] } };
    latestCreatedExecution?: {
        name: string;
        createTime: string;
        completionTime?: string;
        completionStatus?: string;
    };
}

export interface Execution {
    name: string;
    createTime: string;
    completionTime?: string;
    succeededCount?: number;
    failedCount?: number;
}

export interface Schedule {
    name: string;
    schedule: string;
    timeZone: string;
    state: string;
    lastAttemptTime?: string;
    scheduleTime?: string;
    /** Google's code for the last call. Nothing in it: it went well. */
    status?: { code?: number };
}

const RUN = `https://run.googleapis.com/v2/${LOCATION}`;

export const services = () => list<Service>(`${RUN}/services`, "services");
export const jobs = () => list<Job>(`${RUN}/jobs`, "jobs");
export const schedules = () =>
    list<Schedule>(
        `https://cloudscheduler.googleapis.com/v1/${LOCATION}/jobs`,
        "jobs",
    );

/** The last ones, newest first. */
export const executions = async (job: string): Promise<Execution[]> =>
    (
        await call<{ executions?: Execution[] }>(
            `${RUN}/jobs/${job}/executions?pageSize=5`,
        )
    ).executions ?? [];

export const execution = (job: string, name: string) =>
    call<Execution>(`${RUN}/jobs/${job}/executions/${name}`);

/** Starts a job, and answers with the name of its execution. */
export const runJob = async (job: string): Promise<string> => {
    const { metadata } = await call<{ metadata: { name: string } }>(
        `${RUN}/jobs/${job}:run`,
        {},
    );
    return shortName(metadata.name);
};

interface Series {
    resource: { labels: Record<string, string> };
    points: { value: { int64Value?: string } }[];
}

/** How many copies of each service are up. Google knows it a few minutes late. */
export const instances = async (): Promise<Map<string, number>> => {
    const now = Date.now();
    const query = new URLSearchParams({
        filter: 'metric.type="run.googleapis.com/container/instance_count"',
        "interval.startTime": new Date(now - 6 * 60_000).toISOString(),
        "interval.endTime": new Date(now).toISOString(),
    });
    const { timeSeries = [] } = await call<{ timeSeries?: Series[] }>(
        `https://monitoring.googleapis.com/v3/projects/${PROJECT}/timeSeries?${query}`,
    );
    const counts = new Map<string, number>();
    for (const { resource, points } of timeSeries) {
        const name = resource.labels.service_name;
        if (!name) continue;
        // The newest point comes first.
        const count = Number(points[0]?.value.int64Value ?? 0);
        counts.set(name, (counts.get(name) ?? 0) + count);
    }
    return counts;
};

export interface LogEntry {
    insertId: string;
    timestamp: string;
    severity?: string;
    textPayload?: string;
    jsonPayload?: Record<string, unknown>;
    protoPayload?: { methodName?: string; status?: { message?: string } };
    httpRequest?: {
        requestMethod?: string;
        requestUrl?: string;
        status?: number;
        latency?: string;
    };
    labels?: Record<string, string>;
}

/** The last entries that match, oldest first. */
export const logs = async (
    filter: string,
    limit: number,
): Promise<LogEntry[]> => {
    const { entries = [] } = await call<{ entries?: LogEntry[] }>(
        "https://logging.googleapis.com/v2/entries:list",
        {
            resourceNames: [`projects/${PROJECT}`],
            filter,
            orderBy: "timestamp desc",
            pageSize: limit,
        },
    );
    return entries.reverse();
};

/** `projects/…/services/linlin-server` → `linlin-server` */
export const shortName = (name: string): string => name.split("/").at(-1)!;
