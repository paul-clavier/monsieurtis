import { act, useApi } from "#/api";
import type { Deletion } from "#/blocks/confirm-delete";
import { ConfirmDelete } from "#/blocks/confirm-delete";
import { Page } from "#/layouts/page";
import type {
    Connector,
    ConnectorGrant,
    Profile,
    ProfileInput,
    ToolMode,
} from "#shared/types";
import { Badge } from "@monsieurtis/ui/components/badge";
import { Button } from "@monsieurtis/ui/components/button";
import {
    Collapsible,
    CollapsibleContent,
    CollapsibleTrigger,
} from "@monsieurtis/ui/components/collapsible";
import {
    Field,
    FieldGroup,
    FieldLabel,
} from "@monsieurtis/ui/components/field";
import { Input } from "@monsieurtis/ui/components/input";
import {
    Item,
    ItemActions,
    ItemContent,
    ItemDescription,
    ItemGroup,
    ItemTitle,
} from "@monsieurtis/ui/components/item";
import { Switch } from "@monsieurtis/ui/components/switch";
import { Textarea } from "@monsieurtis/ui/components/textarea";
import {
    ToggleGroup,
    ToggleGroupItem,
} from "@monsieurtis/ui/components/toggle-group";
import {
    ChevronRightIcon,
    PencilIcon,
    PlusIcon,
    Trash2Icon,
} from "lucide-react";
import { useState } from "react";

const NEW: ProfileInput = {
    name: "",
    prompt: "",
    memory: true,
    includeAll: false,
    connectors: {},
    skills: {},
};

export const ProfilesPage = () => {
    const { data: profiles = [] } = useApi("listProfiles");
    const [editing, setEditing] = useState<Profile | ProfileInput | null>(null);
    const [deletion, setDeletion] = useState<Deletion | null>(null);

    if (editing)
        return (
            <ProfileForm initial={editing} onDone={() => setEditing(null)} />
        );
    return (
        <Page
            title="Profiles"
            actions={
                <Button size="sm" onClick={() => setEditing(NEW)}>
                    <PlusIcon /> New profile
                </Button>
            }
        >
            <ItemGroup className="gap-2">
                {profiles.map((profile) => (
                    <Item key={profile.id} variant="outline" size="sm">
                        <ItemContent>
                            <ItemTitle>
                                {profile.name}
                                {profile.memory && (
                                    <Badge variant="secondary">Memory</Badge>
                                )}
                            </ItemTitle>
                            <ItemDescription className="truncate">
                                {profile.prompt}
                            </ItemDescription>
                        </ItemContent>
                        <ItemActions>
                            <Button
                                size="icon-sm"
                                variant="ghost"
                                aria-label={`Edit ${profile.name}`}
                                onClick={() => setEditing(profile)}
                            >
                                <PencilIcon />
                            </Button>
                            {!profile.isDefault && (
                                <Button
                                    size="icon-sm"
                                    variant="ghost"
                                    className="text-destructive"
                                    aria-label={`Delete ${profile.name}`}
                                    onClick={() =>
                                        setDeletion({
                                            title: `Delete "${profile.name}"?`,
                                            detail: "Its memory is deleted too, and its sessions go to the default profile. You can't undo this action.",
                                            run: () =>
                                                act(
                                                    "deleteProfile",
                                                    profile.id,
                                                ),
                                        })
                                    }
                                >
                                    <Trash2Icon />
                                </Button>
                            )}
                        </ItemActions>
                    </Item>
                ))}
            </ItemGroup>
            <ConfirmDelete
                deletion={deletion}
                onClose={() => setDeletion(null)}
            />
        </Page>
    );
};

const ProfileForm = ({
    initial,
    onDone,
}: {
    initial: Profile | ProfileInput;
    onDone: () => void;
}) => {
    const [profile, setProfile] = useState<ProfileInput>(initial);
    const { data: connectors = [] } = useApi("listConnectors");
    const { data: skills = [] } = useApi("listSkills");
    const update = (change: Partial<ProfileInput>) =>
        setProfile((current) => ({ ...current, ...change }));

    const save = async () => {
        const { id, name, prompt, memory, includeAll } = profile;
        const saved = await act("saveProfile", {
            id,
            name: name.trim(),
            prompt,
            memory,
            includeAll,
            connectors: profile.connectors,
            skills: profile.skills,
        });
        if (saved.ok) onDone();
    };

    return (
        <Page
            title={initial.name || "New profile"}
            actions={
                <>
                    <Button size="sm" variant="outline" onClick={onDone}>
                        Cancel
                    </Button>
                    <Button
                        size="sm"
                        disabled={!profile.name.trim()}
                        onClick={() => void save()}
                    >
                        Save
                    </Button>
                </>
            }
        >
            <FieldGroup>
                <Field>
                    <FieldLabel htmlFor="profile-name">Name</FieldLabel>
                    <Input
                        id="profile-name"
                        value={profile.name}
                        onChange={(e) => update({ name: e.target.value })}
                    />
                </Field>
                <Field>
                    <FieldLabel htmlFor="profile-prompt">
                        System prompt
                    </FieldLabel>
                    <Textarea
                        id="profile-prompt"
                        className="max-h-96 min-h-28"
                        value={profile.prompt}
                        onChange={(e) => update({ prompt: e.target.value })}
                    />
                </Field>
                <Field orientation="horizontal">
                    <FieldLabel htmlFor="profile-memory">Memory</FieldLabel>
                    <Switch
                        id="profile-memory"
                        checked={profile.memory}
                        onCheckedChange={(memory) => update({ memory })}
                    />
                </Field>
                <Field orientation="horizontal">
                    <FieldLabel htmlFor="profile-all">
                        Include new connectors and skills
                    </FieldLabel>
                    <Switch
                        id="profile-all"
                        checked={profile.includeAll}
                        onCheckedChange={(includeAll) => update({ includeAll })}
                    />
                </Field>
            </FieldGroup>

            <section className="flex flex-col gap-2">
                <h2 className="font-medium">Connectors</h2>
                {connectors.map((connector) => (
                    <ConnectorGrantRow
                        key={connector.id}
                        connector={connector}
                        grant={
                            profile.connectors[connector.id] ?? {
                                enabled: profile.includeAll,
                                tools: {},
                            }
                        }
                        onChange={(grant) =>
                            update({
                                connectors: {
                                    ...profile.connectors,
                                    [connector.id]: grant,
                                },
                            })
                        }
                    />
                ))}
            </section>

            <section className="flex flex-col gap-2">
                <h2 className="font-medium">Skills</h2>
                {skills.length === 0 && (
                    <div className="text-sm text-muted-foreground">
                        No skills yet
                    </div>
                )}
                {skills.map((skill) => (
                    <label
                        key={skill.name}
                        className="flex items-center gap-3 rounded-md border px-4 py-2.5"
                    >
                        <span className="min-w-0 flex-1">
                            <span className="block font-medium">
                                {skill.name}
                            </span>
                            <span className="block truncate text-xs text-muted-foreground">
                                {skill.description}
                            </span>
                        </span>
                        <Switch
                            aria-label={skill.name}
                            checked={
                                profile.skills[skill.name] ?? profile.includeAll
                            }
                            onCheckedChange={(on) =>
                                update({
                                    skills: {
                                        ...profile.skills,
                                        [skill.name]: on,
                                    },
                                })
                            }
                        />
                    </label>
                ))}
            </section>

            {profile.id && <Memories profileId={profile.id} />}
        </Page>
    );
};

const ConnectorGrantRow = ({
    connector,
    grant,
    onChange,
}: {
    connector: Connector;
    grant: ConnectorGrant;
    onChange: (grant: ConnectorGrant) => void;
}) => (
    <Collapsible className="rounded-md border">
        <div className="flex items-center gap-3 px-4 py-2.5">
            <CollapsibleTrigger className="group flex min-w-0 flex-1 items-center gap-2 text-left">
                <ChevronRightIcon className="size-4 shrink-0 transition-transform group-data-[state=open]:rotate-90" />
                <span className="font-medium">{connector.name}</span>
                <span className="truncate text-xs text-muted-foreground">
                    {connector.description}
                </span>
            </CollapsibleTrigger>
            <Switch
                aria-label={connector.name}
                checked={grant.enabled}
                onCheckedChange={(enabled) => onChange({ ...grant, enabled })}
            />
        </div>
        <CollapsibleContent className="border-t">
            {connector.tools.map((tool) => (
                <div
                    key={tool.name}
                    className="flex items-center gap-3 px-4 py-1.5"
                >
                    <div className="min-w-0 flex-1">
                        <div className="truncate text-sm">{tool.label}</div>
                        <div className="truncate text-xs text-muted-foreground">
                            {tool.description}
                        </div>
                    </div>
                    <ToggleGroup
                        type="single"
                        size="sm"
                        variant="outline"
                        aria-label={tool.label}
                        disabled={!grant.enabled}
                        value={grant.tools[tool.name] ?? tool.defaultMode}
                        onValueChange={(mode) =>
                            mode &&
                            onChange({
                                ...grant,
                                tools: {
                                    ...grant.tools,
                                    [tool.name]: mode as ToolMode,
                                },
                            })
                        }
                    >
                        <ToggleGroupItem value="off">Off</ToggleGroupItem>
                        <ToggleGroupItem value="ask">Ask</ToggleGroupItem>
                        <ToggleGroupItem value="on">On</ToggleGroupItem>
                    </ToggleGroup>
                </div>
            ))}
        </CollapsibleContent>
    </Collapsible>
);

const Memories = ({ profileId }: { profileId: string }) => {
    const { data: memories = [] } = useApi("listMemories", profileId);
    if (memories.length === 0) return null;
    return (
        <section className="flex flex-col gap-2">
            <h2 className="font-medium">Memory</h2>
            {memories.map((memory) => (
                <div
                    key={memory.id}
                    className="flex items-center gap-3 rounded-md border px-4 py-1.5"
                >
                    <span className="selectable flex-1 text-sm">
                        {memory.content}
                    </span>
                    <Button
                        size="icon-sm"
                        variant="ghost"
                        className="text-destructive"
                        aria-label="Forget"
                        onClick={() => void act("deleteMemory", memory.id)}
                    >
                        <Trash2Icon />
                    </Button>
                </div>
            ))}
        </section>
    );
};
