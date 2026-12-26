import { act, useApi } from "#/api";
import type { Deletion } from "#/blocks/confirm-delete";
import { ConfirmDelete } from "#/blocks/confirm-delete";
import { History } from "#/blocks/history";
import { Row, RowAction, RowDelete, Rows } from "#/blocks/rows";
import { Page } from "#/layouts/page";
import type { Skill } from "#shared/types";
import { Badge } from "@monsieurtis/ui/components/badge";
import { Button } from "@monsieurtis/ui/components/button";
import {
    Dialog,
    DialogContent,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@monsieurtis/ui/components/dialog";
import {
    Empty,
    EmptyHeader,
    EmptyMedia,
    EmptyTitle,
} from "@monsieurtis/ui/components/empty";
import {
    Field,
    FieldGroup,
    FieldLabel,
} from "@monsieurtis/ui/components/field";
import { Input } from "@monsieurtis/ui/components/input";
import { Textarea } from "@monsieurtis/ui/components/textarea";
import {
    FolderInputIcon,
    PencilIcon,
    PlusIcon,
    SparklesIcon,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

const NEW: Skill = { name: "", description: "", content: "" };

export const SkillsPage = () => {
    const { data: skills } = useApi("listSkills");
    const [editing, setEditing] = useState<Skill | null>(null);
    const [deletion, setDeletion] = useState<Deletion | null>(null);

    const [search, setSearch] = useState("");
    const [tag, setTag] = useState<string | null>(null);

    const tags = [...new Set(skills?.flatMap((s) => s.tags ?? []))].sort();
    // Its last skill may be gone.
    const on = tag && tags.includes(tag) ? tag : null;
    const words = search.toLowerCase().split(/\s+/).filter(Boolean);
    const shown = skills?.filter((skill) => {
        const text = [skill.name, skill.description, ...(skill.tags ?? [])]
            .join(" ")
            .toLowerCase();
        return (
            (!on || skill.tags?.includes(on)) &&
            words.every((word) => text.includes(word))
        );
    });

    const importFolder = async () => {
        const imported = await act("importSkills");
        if (imported.ok && imported.value.length > 0)
            toast.success(`Imported ${imported.value.join(", ")}`);
    };

    return (
        <Page
            title="Skills"
            actions={
                <>
                    <Button
                        size="sm"
                        variant="outline"
                        onClick={() => void importFolder()}
                    >
                        <FolderInputIcon /> Import
                    </Button>
                    <Button size="sm" onClick={() => setEditing(NEW)}>
                        <PlusIcon /> New skill
                    </Button>
                </>
            }
        >
            {skills?.length === 0 && (
                <Empty>
                    <EmptyHeader>
                        <EmptyMedia variant="icon">
                            <SparklesIcon />
                        </EmptyMedia>
                        <EmptyTitle>No skills yet</EmptyTitle>
                    </EmptyHeader>
                </Empty>
            )}
            {skills && skills.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                    <Input
                        type="search"
                        aria-label="Search skills"
                        placeholder="Search"
                        className="h-8 w-56"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                    />
                    {tags.map((name) => (
                        <Button
                            key={name}
                            size="sm"
                            variant={on === name ? "default" : "outline"}
                            aria-pressed={on === name}
                            className="h-7 rounded-full px-3 text-xs"
                            onClick={() => setTag(on === name ? null : name)}
                        >
                            {name}
                        </Button>
                    ))}
                </div>
            )}
            <Rows empty={skills?.length ? "No results" : undefined}>
                {shown?.map((skill) => (
                    <Row
                        key={skill.name}
                        name={skill.name}
                        detail={skill.description}
                        status={skill.tags?.map((name) => (
                            <Badge key={name} variant="secondary">
                                {name}
                            </Badge>
                        ))}
                        onOpen={() => setEditing(skill)}
                    >
                        <RowAction
                            label={`Edit ${skill.name}`}
                            icon={PencilIcon}
                            onClick={() => setEditing(skill)}
                        />
                        <RowDelete
                            label={`Delete ${skill.name}`}
                            onClick={() =>
                                setDeletion({
                                    title: `Delete "${skill.name}"?`,
                                    detail: "It goes to the Trash.",
                                    run: () => act("deleteSkill", skill.name),
                                })
                            }
                        />
                    </Row>
                ))}
            </Rows>
            <Dialog
                open={editing !== null}
                onOpenChange={(open) => !open && setEditing(null)}
            >
                <DialogContent
                    aria-describedby={undefined}
                    className="sm:max-w-2xl"
                >
                    {editing && (
                        <SkillForm
                            initial={editing}
                            onDone={() => setEditing(null)}
                        />
                    )}
                </DialogContent>
            </Dialog>
            <ConfirmDelete
                deletion={deletion}
                onClose={() => setDeletion(null)}
            />
        </Page>
    );
};

const skillText = ({ name, description, tags = [], content }: Skill) =>
    [
        `Name: ${name}`,
        `When to use it: ${description}`,
        `Tags: ${tags.join(", ")}`,
        "",
        content,
    ].join("\n");

const SkillForm = ({
    initial,
    onDone,
}: {
    initial: Skill;
    onDone: () => void;
}) => {
    const [skill, setSkill] = useState(initial);
    const [tags, setTags] = useState((initial.tags ?? []).join(", "));
    const { data: versions = [] } = useApi("listSkillVersions", initial.name);
    const typed: Skill = {
        ...skill,
        tags: tags
            .split(",")
            .map((tag) => tag.trim())
            .filter(Boolean),
    };
    const update = (change: Partial<Skill>) =>
        setSkill((current) => ({ ...current, ...change }));
    const save = async () => {
        if ((await act("saveSkill", typed, initial.name || null)).ok) onDone();
    };
    return (
        <form
            className="flex min-w-0 flex-col gap-5"
            onSubmit={(e) => {
                e.preventDefault();
                void save();
            }}
        >
            <DialogHeader>
                <DialogTitle>{initial.name || "New skill"}</DialogTitle>
            </DialogHeader>
            <FieldGroup>
                <Field>
                    <FieldLabel htmlFor="skill-name">Name</FieldLabel>
                    <Input
                        id="skill-name"
                        placeholder="weekly-review"
                        value={skill.name}
                        onChange={(e) => update({ name: e.target.value })}
                    />
                </Field>
                <Field>
                    <FieldLabel htmlFor="skill-description">
                        When to use it
                    </FieldLabel>
                    <Input
                        id="skill-description"
                        value={skill.description}
                        onChange={(e) =>
                            update({ description: e.target.value })
                        }
                    />
                </Field>
                <Field>
                    <FieldLabel htmlFor="skill-tags">Tags</FieldLabel>
                    <Input
                        id="skill-tags"
                        placeholder="writing, weekly"
                        value={tags}
                        onChange={(e) => setTags(e.target.value)}
                    />
                </Field>
                <Field>
                    <FieldLabel htmlFor="skill-content">
                        Instructions
                    </FieldLabel>
                    <Textarea
                        id="skill-content"
                        className="h-72 font-mono text-xs"
                        value={skill.content}
                        onChange={(e) => update({ content: e.target.value })}
                    />
                </Field>
            </FieldGroup>
            <DialogFooter>
                <div className="mr-auto">
                    <History
                        versions={versions}
                        current={typed}
                        textOf={skillText}
                        onRestore={(before) => {
                            setSkill(before);
                            setTags((before.tags ?? []).join(", "));
                        }}
                    />
                </div>
                <Button type="button" variant="outline" onClick={onDone}>
                    Cancel
                </Button>
                <Button
                    type="submit"
                    disabled={!skill.name || !skill.description}
                >
                    Save
                </Button>
            </DialogFooter>
        </form>
    );
};
