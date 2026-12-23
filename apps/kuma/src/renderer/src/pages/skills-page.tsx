import { act, useApi } from "#/api";
import type { Deletion } from "#/blocks/confirm-delete";
import { ConfirmDelete } from "#/blocks/confirm-delete";
import { Page } from "#/layouts/page";
import type { Skill } from "#shared/types";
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
import {
    Item,
    ItemActions,
    ItemContent,
    ItemDescription,
    ItemGroup,
    ItemTitle,
} from "@monsieurtis/ui/components/item";
import { Textarea } from "@monsieurtis/ui/components/textarea";
import {
    FolderInputIcon,
    PencilIcon,
    PlusIcon,
    SparklesIcon,
    Trash2Icon,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

const NEW: Skill = { name: "", description: "", content: "" };

export const SkillsPage = () => {
    const { data: skills = [] } = useApi("listSkills");
    const [editing, setEditing] = useState<Skill | null>(null);
    const [deletion, setDeletion] = useState<Deletion | null>(null);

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
            {skills.length === 0 && (
                <Empty>
                    <EmptyHeader>
                        <EmptyMedia variant="icon">
                            <SparklesIcon />
                        </EmptyMedia>
                        <EmptyTitle>No skills yet</EmptyTitle>
                    </EmptyHeader>
                </Empty>
            )}
            <ItemGroup className="gap-2">
                {skills.map((skill) => (
                    <Item key={skill.name} variant="outline" size="sm">
                        <ItemContent>
                            <ItemTitle>{skill.name}</ItemTitle>
                            <ItemDescription>
                                {skill.description}
                            </ItemDescription>
                        </ItemContent>
                        <ItemActions>
                            <Button
                                size="icon-sm"
                                variant="ghost"
                                aria-label={`Edit ${skill.name}`}
                                onClick={() => setEditing(skill)}
                            >
                                <PencilIcon />
                            </Button>
                            <Button
                                size="icon-sm"
                                variant="ghost"
                                className="text-destructive"
                                aria-label={`Delete ${skill.name}`}
                                onClick={() =>
                                    setDeletion({
                                        title: `Delete "${skill.name}"?`,
                                        detail: "It goes to the Trash.",
                                        run: () =>
                                            act("deleteSkill", skill.name),
                                    })
                                }
                            >
                                <Trash2Icon />
                            </Button>
                        </ItemActions>
                    </Item>
                ))}
            </ItemGroup>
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

const SkillForm = ({
    initial,
    onDone,
}: {
    initial: Skill;
    onDone: () => void;
}) => {
    const [skill, setSkill] = useState(initial);
    const update = (change: Partial<Skill>) =>
        setSkill((current) => ({ ...current, ...change }));
    const save = async () => {
        if ((await act("saveSkill", skill, initial.name || null)).ok) onDone();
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
