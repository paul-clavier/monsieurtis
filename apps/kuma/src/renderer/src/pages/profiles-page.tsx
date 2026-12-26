import { act, useApi } from "#/api";
import type { Deletion } from "#/blocks/confirm-delete";
import { ConfirmDelete } from "#/blocks/confirm-delete";
import { ConnectorAccess } from "#/blocks/connector-access";
import { History } from "#/blocks/history";
import { profileIcon } from "#/blocks/profile-select";
import { Mark, Row, RowAction, RowDelete, Rows, Section } from "#/blocks/rows";
import { useNavigation } from "#/hooks/navigation";
import { Page } from "#/layouts/page";
import { AUTO_PROFILE, isBuiltIn, LIGHT_PROFILE } from "#shared/mentions";
import type { Profile, ProfileInput } from "#shared/types";
import { Badge } from "@monsieurtis/ui/components/badge";
import { Button } from "@monsieurtis/ui/components/button";
import {
    Field,
    FieldGroup,
    FieldLabel,
} from "@monsieurtis/ui/components/field";
import { Input } from "@monsieurtis/ui/components/input";
import { Switch } from "@monsieurtis/ui/components/switch";
import { Textarea } from "@monsieurtis/ui/components/textarea";
import { BrainIcon, PencilIcon, PlusIcon } from "lucide-react";
import { useState } from "react";

const NEW: ProfileInput = {
    name: "",
    prompt: "",
    memory: true,
    includeAll: false,
    connectors: {},
    skills: {},
};

const LIGHT_DETAIL = "Loads tools and skills only when you mention them";
const AUTO_DETAIL = "Never asks for your permission";

const detailOf = (id: string) =>
    ({ [LIGHT_PROFILE]: LIGHT_DETAIL, [AUTO_PROFILE]: AUTO_DETAIL })[id];

export const ProfilesPage = ({ id }: { id?: string }) => {
    const { go } = useNavigation();
    const { data: profiles = [] } = useApi("listProfiles");
    const [editing, setEditing] = useState<Profile | ProfileInput | null>(null);
    const [deletion, setDeletion] = useState<Deletion | null>(null);

    const linked = profiles.find((p) => p.id === id);
    const shown = editing ?? linked;
    if (shown)
        return (
            <ProfileForm
                initial={shown}
                onDone={() =>
                    linked ? go({ page: "profiles" }) : setEditing(null)
                }
            />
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
            <Rows>
                {profiles.map((profile) => (
                    <Row
                        key={profile.id}
                        icon={
                            <Mark
                                name={profile.name}
                                icon={profileIcon(profile.id)}
                            />
                        }
                        name={profile.name}
                        status={
                            <>
                                {isBuiltIn(profile.id) && (
                                    <Badge variant="secondary">Built-in</Badge>
                                )}
                                {profile.memory && (
                                    <span className="flex items-center gap-1 text-xs font-normal text-muted-foreground">
                                        <BrainIcon className="size-3.5" />{" "}
                                        Memory
                                    </span>
                                )}
                            </>
                        }
                        detail={profile.prompt || detailOf(profile.id)}
                        onOpen={() => setEditing(profile)}
                    >
                        <RowAction
                            label={`Edit ${profile.name}`}
                            icon={PencilIcon}
                            onClick={() => setEditing(profile)}
                        />
                        {isBuiltIn(profile.id) ? (
                            // Keeps the pencils in line.
                            <span className="size-8" />
                        ) : (
                            <RowDelete
                                label={`Delete ${profile.name}`}
                                onClick={() =>
                                    setDeletion({
                                        title: `Delete "${profile.name}"?`,
                                        detail: "Its memory is deleted too, and its sessions go to the default profile. You can't undo this action.",
                                        run: () =>
                                            act("deleteProfile", profile.id),
                                    })
                                }
                            />
                        )}
                    </Row>
                ))}
            </Rows>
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
                    {profile.id && (
                        <ProfileHistory
                            id={profile.id}
                            current={profile}
                            onRestore={(before) =>
                                setProfile({ ...before, id: profile.id })
                            }
                        />
                    )}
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
            {profile.id === LIGHT_PROFILE && (
                <p className="text-sm text-muted-foreground">
                    {LIGHT_DETAIL}. Write @files or /skill-name in a message: it
                    stays for that session. What you turn on here is always
                    loaded.
                </p>
            )}
            {profile.id === AUTO_PROFILE && (
                <p className="text-sm text-muted-foreground">
                    {AUTO_DETAIL}: commands, files outside the folder, clicks
                    and scripts all run at once. Turn off here what it must not
                    use.
                </p>
            )}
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
            </FieldGroup>

            <Rows>
                <SwitchRow
                    label="Memory"
                    checked={profile.memory}
                    onChange={(memory) => update({ memory })}
                />
                <SwitchRow
                    label="Include new connectors and skills"
                    checked={profile.includeAll}
                    onChange={(includeAll) => update({ includeAll })}
                />
            </Rows>

            <Section title="Connectors">
                <Rows>
                    {connectors.map((connector) => (
                        <ConnectorAccess
                            key={connector.id}
                            connector={connector}
                            neverAsks={profile.id === AUTO_PROFILE}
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
                </Rows>
            </Section>

            <Section title="Skills">
                <Rows empty="No skills yet">
                    {skills.map((skill) => (
                        <SwitchRow
                            key={skill.name}
                            label={skill.name}
                            detail={skill.description}
                            checked={
                                profile.skills[skill.name] ?? profile.includeAll
                            }
                            onChange={(on) =>
                                update({
                                    skills: {
                                        ...profile.skills,
                                        [skill.name]: on,
                                    },
                                })
                            }
                        />
                    ))}
                </Rows>
            </Section>

            {profile.id && <Memories profileId={profile.id} />}
        </Page>
    );
};

const ProfileHistory = ({
    id,
    ...props
}: {
    id: string;
    current: ProfileInput;
    onRestore: (profile: ProfileInput) => void;
}) => {
    const { data: versions = [] } = useApi("listProfileVersions", id);
    return <History versions={versions} textOf={profileText} {...props} />;
};

const profileText = (profile: ProfileInput) =>
    [
        `Name: ${profile.name}`,
        `Memory: ${profile.memory ? "on" : "off"}`,
        `New connectors and skills: ${profile.includeAll ? "on" : "off"}`,
        "",
        profile.prompt,
        "",
        `Connectors: ${JSON.stringify(profile.connectors, null, 2)}`,
        `Skills: ${JSON.stringify(profile.skills, null, 2)}`,
    ].join("\n");

const SwitchRow = ({
    label,
    detail,
    checked,
    onChange,
}: {
    label: string;
    detail?: string;
    checked: boolean;
    onChange: (checked: boolean) => void;
}) => (
    <Row name={label} detail={detail} onOpen={() => onChange(!checked)}>
        <Switch
            aria-label={label}
            checked={checked}
            onCheckedChange={onChange}
        />
    </Row>
);

const Memories = ({ profileId }: { profileId: string }) => {
    const { data: memories = [] } = useApi("listMemories", profileId);
    if (memories.length === 0) return null;
    return (
        <Section title="Memory">
            <Rows>
                {memories.map((memory) => (
                    <div
                        key={memory.id}
                        role="listitem"
                        className="flex items-center gap-3 px-4 py-2"
                    >
                        <span className="selectable flex-1 text-sm">
                            {memory.content}
                        </span>
                        <RowDelete
                            label="Forget"
                            onClick={() => void act("deleteMemory", memory.id)}
                        />
                    </div>
                ))}
            </Rows>
        </Section>
    );
};
