import type { ApiMethod, KumaApi, KumaBridge } from "#shared/api";
import type { Topic } from "#shared/types";
import { QueryClient, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";

declare global {
    interface Window {
        kuma: KumaBridge;
    }
}

type Args<TMethod extends ApiMethod> = Parameters<KumaApi[TMethod]>;
type Result<TMethod extends ApiMethod> = Awaited<ReturnType<KumaApi[TMethod]>>;

export const invoke = <TMethod extends ApiMethod>(
    method: TMethod,
    ...args: Args<TMethod>
): Promise<Result<TMethod>> => window.kuma.invoke(method, ...args);

/** For an action: shows its error, and says whether it worked. */
export const act = async <TMethod extends ApiMethod>(
    method: TMethod,
    ...args: Args<TMethod>
): Promise<{ ok: true; value: Result<TMethod> } | { ok: false }> => {
    try {
        return { ok: true, value: await invoke(method, ...args) };
    } catch (error) {
        toast.error((error as Error).message);
        return { ok: false };
    }
};

export const queryClient = new QueryClient({
    defaultOptions: {
        // The main process says when something changed.
        queries: { staleTime: Infinity, retry: false, networkMode: "always" },
    },
});

const TOPICS: Record<Topic, ApiMethod[]> = {
    state: ["getState", "listModels"],
    sessions: ["listSessions"],
    groups: ["listGroups"],
    profiles: ["listProfiles", "listProfileVersions"],
    connectors: ["listConnectors", "hasGoogleClient"],
    skills: ["listSkills", "listSkillVersions"],
    artefacts: ["listArtefacts", "listArtefactGroups"],
    triggers: ["listTriggers"],
    memories: ["listMemories"],
    localTools: ["listLocalTools"],
    usage: ["getUsage", "getRemoteUsage"],
};

export const invalidate = (topics: Topic[]) => {
    for (const topic of topics)
        for (const method of TOPICS[topic])
            void queryClient.invalidateQueries({ queryKey: [method] });
};

/** Reads from the main process, kept up to date. */
export const useApi = <TMethod extends ApiMethod>(
    method: TMethod,
    ...args: Args<TMethod>
) =>
    useQuery<Result<TMethod>>({
        queryKey: [method, ...args],
        queryFn: () => invoke(method, ...args),
    });
