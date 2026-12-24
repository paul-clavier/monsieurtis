import type { KubeContext } from "#shared/types";
import { rmSync } from "node:fs";
import { passingFolder } from "../paths";
import { ensureProgram } from "../programs";
import { runCommand } from "./run-command";

interface KubeUser {
    token?: string;
    exec?: { command?: string };
    "auth-provider"?: unknown;
    "client-certificate"?: string;
    "client-key"?: string;
    tokenFile?: string;
    [key: string]: unknown;
}

interface KubeCluster {
    server?: string;
    "certificate-authority"?: string;
}

/** A kubeconfig, as kubectl prints it in JSON. */
interface Kubeconfig {
    "current-context"?: string;
    contexts?: {
        name: string;
        context: { cluster: string; user: string; namespace?: string };
    }[];
    clusters?: { name: string; cluster: KubeCluster }[];
    users?: { name: string; user: KubeUser }[];
}

const parse = async (text: string): Promise<Kubeconfig> => {
    const kubectl = await ensureProgram("kubectl");
    const folder = passingFolder();
    try {
        const json = await runCommand(
            kubectl,
            ["config", "view", "--raw", "-o", "json"],
            {
                cwd: folder,
                signal: AbortSignal.timeout(20_000),
                // Read from there: a file would hold the keys.
                env: { KUBECONFIG: "/dev/stdin", HOME: folder },
                input: text,
            },
        );
        return JSON.parse(json) as Kubeconfig;
    } catch {
        // kubectl's own message can quote the file, keys included.
        throw new Error("This isn't a kubeconfig");
    } finally {
        rmSync(folder, { recursive: true, force: true });
    }
};

const find = (config: Kubeconfig, name: string) => {
    const context = config.contexts?.find((c) => c.name === name)?.context;
    const cluster = config.clusters?.find((c) => c.name === context?.cluster);
    const user = config.users?.find((u) => u.name === context?.user);
    return context && cluster?.cluster.server
        ? { context, cluster: cluster.cluster, user: user?.user ?? {} }
        : null;
};

/**
 * Whether this login needs something of the computer it comes from: a program
 * that makes tokens, or a file. A token has to take its place.
 */
const needsToken = (user: KubeUser): boolean =>
    !user.token &&
    !(user["client-certificate-data"] && user["client-key-data"]);

export const listContexts = async (text: string): Promise<KubeContext[]> => {
    const config = await parse(text);
    const contexts = (config.contexts ?? []).flatMap(({ name }) => {
        const found = find(config, name);
        return found
            ? [
                  {
                      name,
                      server: found.cluster.server!,
                      needsToken: needsToken(found.user),
                  },
              ]
            : [];
    });
    if (contexts.length === 0) throw new Error("No cluster in this kubeconfig");
    // The one in use first: it's the likely choice.
    const current = config["current-context"];
    return contexts.sort(
        (a, b) => Number(b.name === current) - Number(a.name === current),
    );
};

/** The variable kubectl gets the login in. */
export const LOGIN_VARIABLE = "KUMA_KUBE_LOGIN";

/**
 * Takes the login out of a kubeconfig that `keepContext` made: the file can
 * then be written, and kubectl asks a shell for what the variable holds.
 */
export const splitLogin = (
    kubeconfig: string,
): { file: string; login: string } => {
    const config = JSON.parse(kubeconfig) as Kubeconfig;
    const user = config.users?.[0]?.user;
    if (!user || needsToken(user))
        throw new Error("This access has to be set up again.");
    const decode = (key: string) =>
        typeof user[key] === "string"
            ? Buffer.from(user[key], "base64").toString()
            : undefined;
    const kind = {
        apiVersion: "client.authentication.k8s.io/v1",
    };
    const exec = {
        ...kind,
        command: "/bin/sh",
        args: ["-c", `printf %s "$${LOGIN_VARIABLE}"`],
        interactiveMode: "Never",
    };
    return {
        file: JSON.stringify({
            ...config,
            users: [{ name: config.users![0]!.name, user: { exec } }],
        }),
        login: JSON.stringify({
            ...kind,
            kind: "ExecCredential",
            status: {
                token: user.token,
                clientCertificateData: decode("client-certificate-data"),
                clientKeyData: decode("client-key-data"),
            },
        }),
    };
};

/** A kubeconfig with this context alone, and nothing in it that runs. */
export const keepContext = async (
    text: string,
    name: string,
    token: string | undefined,
): Promise<{ kubeconfig: string; server: string }> => {
    const found = find(await parse(text), name);
    if (!found) throw new Error("Unknown context");
    const { context, cluster, user } = found;
    if (cluster["certificate-authority"])
        throw new Error(
            "This kubeconfig points to a certificate file. Export it with `kubectl config view --raw --flatten`.",
        );
    if (needsToken(user) && !token) throw new Error("Enter a token");
    const login: KubeUser = token
        ? { token }
        : Object.fromEntries(
              ["token", "client-certificate-data", "client-key-data"]
                  .filter((key) => user[key])
                  .map((key) => [key, user[key]]),
          );
    return {
        server: cluster.server!,
        kubeconfig: JSON.stringify({
            apiVersion: "v1",
            kind: "Config",
            "current-context": name,
            contexts: [
                {
                    name,
                    context: {
                        cluster: "cluster",
                        user: "user",
                        ...(context.namespace
                            ? { namespace: context.namespace }
                            : {}),
                    },
                },
            ],
            clusters: [{ name: "cluster", cluster }],
            users: [{ name: "user", user: login }],
        }),
    };
};
