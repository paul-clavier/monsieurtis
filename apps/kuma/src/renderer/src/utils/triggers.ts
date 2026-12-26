import type { Trigger, TriggerInput } from "#shared/types";
import { toast } from "sonner";

export const inputOf = (trigger: Trigger): TriggerInput => ({
    id: trigger.id,
    kind: trigger.kind,
    name: trigger.name,
    prompt: trigger.prompt,
    folder: trigger.folder,
    profileId: trigger.profileId,
    enabled: trigger.enabled,
    cron: trigger.cron,
    timeZone: trigger.timeZone,
    remote: trigger.remote,
});

export const copyAddress = async (url: string) => {
    await navigator.clipboard.writeText(url);
    toast.success("Address copied");
};
