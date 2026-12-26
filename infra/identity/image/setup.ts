/**
 * Runs once per deploy, before the identity service: migrates the databases of
 * Kratos, Hydra and Keto, then makes the OAuth clients and the access rights
 * match what `variables.tf` declares. What isn't declared any more is removed.
 *
 * The admin APIs are only reachable next to the servers, so it starts its own,
 * on the same databases. It can run again at any time.
 */

interface Client {
    client_id: string;
    [field: string]: unknown;
}

interface Tuple {
    namespace: string;
    object: string;
    relation: string;
    subject_id?: string;
    subject_set?: { namespace: string; object: string; relation: string };
}

interface Desired {
    clients: Client[];
    /** Rights known in advance: the groups'. */
    tuples: Tuple[];
    /** Has every right. Known by email, as the id only exists once signed up. */
    owner: { email: string; apps: string[] };
}

const NAMESPACES = ["app", "team", "crocus-admin"];
const KRATOS = "http://127.0.0.1:4434";
const HYDRA = "http://127.0.0.1:4445";
const KETO_READ = "http://127.0.0.1:4466";
const KETO_WRITE = "http://127.0.0.1:4467";

const need = (name: string) => {
    const value = process.env[name];
    if (!value) throw new Error(`${name} is missing`);
    return value;
};
const desired = JSON.parse(need("DESIRED")) as Desired;

const servers = {
    kratos: {
        env: { DSN: need("KRATOS_DSN") },
        migrate: ["migrate", "sql", "-e", "--yes"],
        ready: `${KRATOS}/admin/health/ready`,
    },
    hydra: {
        env: { DSN: need("HYDRA_DSN") },
        migrate: ["migrate", "sql", "up", "-e", "--yes"],
        ready: `${HYDRA}/health/ready`,
    },
    keto: {
        env: { DSN: need("KETO_DSN") },
        migrate: ["migrate", "up", "--yes"],
        ready: `${KETO_READ}/health/ready`,
    },
};

const call = async (method: string, url: string, body?: unknown) => {
    const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(30_000),
    });
    // Never what was sent: a client can hold a secret.
    if (!response.ok && response.status !== 404)
        throw new Error(
            `${method} ${new URL(url).pathname}: ${response.status}`,
        );
    return response;
};

const startServers = async () => {
    const running = Object.entries(servers).map(
        ([name, { env, migrate, ready }]) => {
            const options = {
                env: { ...process.env, ...env },
                stdout: "ignore",
                stderr: "inherit",
            } as const;
            const config = ["-c", `/config/${name}.yaml`];
            const { exitCode } = Bun.spawnSync(
                [name, ...migrate, ...config],
                options,
            );
            if (exitCode !== 0) throw new Error(`${name} didn't migrate`);
            console.log(`${name}: migrated`);
            return {
                name,
                ready,
                process: Bun.spawn([name, "serve", "all", ...config], options),
            };
        },
    );
    for (const { name, ready } of running) {
        const until = Date.now() + 60_000;
        while (!(await fetch(ready).catch(() => null))?.ok) {
            if (Date.now() > until) throw new Error(`${name} didn't start`);
            await Bun.sleep(200);
        }
    }
    return running;
};

const syncClients = async () => {
    for (const client of desired.clients) {
        const url = `${HYDRA}/admin/clients`;
        const updated = await call("PUT", `${url}/${client.client_id}`, client);
        if (updated.status === 404) await call("POST", url, client);
        console.log(`client ${client.client_id}: up to date`);
    }
    const listed = await call("GET", `${HYDRA}/admin/clients?page_size=500`);
    for (const { client_id } of (await listed.json()) as Client[]) {
        if (desired.clients.some((client) => client.client_id === client_id))
            continue;
        // Its tokens go with it.
        await call("DELETE", `${HYDRA}/admin/clients/${client_id}`);
        console.log(`client ${client_id}: removed`);
    }
};

/** Not by credential: that one doesn't know who came through Google. */
const findOwnerId = async () => {
    let url: string | null = `${KRATOS}/admin/identities?page_size=500`;
    while (url) {
        const response: Response = await call("GET", url);
        const identities = (await response.json()) as {
            id: string;
            traits: { email?: string };
        }[];
        const owner = identities.find(
            ({ traits }) => traits.email === desired.owner.email,
        );
        if (owner) return owner.id;
        const [, next] =
            /<([^>]+)>;\s*rel="next"/.exec(
                response.headers.get("link") ?? "",
            ) ?? [];
        url = next ? new URL(next, KRATOS).href : null;
    }
    return null;
};

const queryOf = ({ subject_id, subject_set, ...tuple }: Tuple) =>
    new URLSearchParams({
        ...tuple,
        ...(subject_set
            ? {
                  "subject_set.namespace": subject_set.namespace,
                  "subject_set.object": subject_set.object,
                  "subject_set.relation": subject_set.relation,
              }
            : { subject_id: subject_id! }),
    }).toString();

const listTuples = async () => {
    const found: Tuple[] = [];
    for (const namespace of NAMESPACES) {
        let pageToken = "";
        do {
            const query = new URLSearchParams({
                namespace,
                page_size: "500",
                page_token: pageToken,
            });
            const page = (await (
                await call("GET", `${KETO_READ}/relation-tuples?${query}`)
            ).json()) as {
                relation_tuples: Tuple[] | null;
                next_page_token?: string;
            };
            found.push(...(page.relation_tuples ?? []));
            pageToken = page.next_page_token ?? "";
        } while (pageToken);
    }
    return found;
};

const syncTuples = async () => {
    const ownerId = await findOwnerId();
    if (!ownerId)
        console.log("The owner hasn't signed up yet: run this again after.");
    const subject_id = `user:${ownerId}`;
    const wanted: Tuple[] = [
        ...desired.tuples,
        ...(ownerId
            ? [
                  {
                      namespace: "crocus-admin",
                      object: "platform",
                      relation: "access",
                      subject_id,
                  },
                  ...desired.owner.apps.flatMap((object) =>
                      ["access", "admin"].map((relation) => ({
                          namespace: "app",
                          object,
                          relation,
                          subject_id,
                      })),
                  ),
              ]
            : []),
    ];
    const current = await listTuples();
    const wantedKeys = new Set(wanted.map(queryOf));
    const currentKeys = new Set(current.map(queryOf));
    const url = `${KETO_WRITE}/admin/relation-tuples`;
    const added = wanted.filter((tuple) => !currentKeys.has(queryOf(tuple)));
    const removed = current.filter((tuple) => !wantedKeys.has(queryOf(tuple)));
    for (const tuple of added) await call("PUT", url, tuple);
    for (const tuple of removed)
        await call("DELETE", `${url}?${queryOf(tuple)}`);
    console.log(`access rights: +${added.length} -${removed.length}`);
};

const running = await startServers();
try {
    await syncClients();
    await syncTuples();
} finally {
    for (const server of running) server.process.kill();
}
process.exit(0);
