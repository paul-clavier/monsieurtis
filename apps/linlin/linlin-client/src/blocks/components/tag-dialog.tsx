import { ApiError } from "@/api/http";
import { useCreateTag, useUpdateTag } from "@/hooks/use-catalog-mutations";
import { apiErrorMessage, useI18n, useLocalizedResolver } from "@/i18n/i18n";
import { flattenBranch, useTagTree } from "@/utils/tags";
import { zodResolver } from "@hookform/resolvers/zod";
import type {
    Tag,
    TagCatalog,
} from "@monsieurtis/linlin-interfaces/domain/tag.entity";
import type {
    TagCreateDTO,
    TagCreateInput,
} from "@monsieurtis/linlin-interfaces/dto/tag.dto";
import { TagCreate } from "@monsieurtis/linlin-interfaces/dto/tag.dto";
import { Button } from "@monsieurtis/ui/components/button";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@monsieurtis/ui/components/dialog";
import {
    Form,
    FormControl,
    FormDescription,
    FormField,
    FormItem,
    FormLabel,
    FormMessage,
} from "@monsieurtis/ui/components/form";
import { Input } from "@monsieurtis/ui/components/input";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@monsieurtis/ui/components/select";
import { Loader2Icon, Trash2Icon } from "lucide-react";
import { useEffect, useId } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

/** Radix Select needs a non-empty value for "no parent". */
const TOP_LEVEL = "__top-level__";

interface TagDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    catalog: TagCatalog;
    /** The tag to edit; without it the dialog creates one. */
    tag?: Tag;
    /** Pre-fills a new tag, e.g. with what was typed in the picker. */
    initialName?: string;
    initialParentName?: string | null;
    onSaved?: (tag: Tag) => void;
    /** Shows a delete button (edit mode). */
    onDelete?: () => void;
}

/** Creates or edits a tag: name, parent tag and group under that parent. */
export const TagDialog = ({
    open,
    onOpenChange,
    catalog,
    tag,
    initialName = "",
    initialParentName = null,
    onSaved,
    onDelete,
}: TagDialogProps) => {
    const listId = useId();
    const { t } = useI18n();
    const tree = useTagTree(catalog);
    const createTag = useCreateTag();
    const updateTag = useUpdateTag();
    const pending = createTag.isPending || updateTag.isPending;
    const resolver = useLocalizedResolver(zodResolver(TagCreate));
    const form = useForm<TagCreateInput, unknown, TagCreateDTO>({ resolver });

    useEffect(() => {
        if (!open) return;
        form.reset(
            tag
                ? {
                      name: tag.name,
                      parentName: tag.parentName,
                      groupName: tree.groupOf(tag)?.name ?? null,
                  }
                : {
                      name: initialName,
                      parentName: initialParentName,
                      groupName: null,
                  },
        );
    }, [open, tag, initialName, initialParentName, form, tree]);

    const parentName = form.watch("parentName") ?? null;
    // A tag cannot go under itself or under a tag below it.
    const excluded = new Set(tag ? tree.subtreeOf(tag.name) : []);
    const parents = flattenBranch(tree.branch()).filter(
        (entry) => !excluded.has(entry.tag.name),
    );
    const groups = tree.groupsOf(parentName);

    const onError = (error: Error) => {
        if (error instanceof ApiError && error.status === 409) {
            form.setError("name", { message: apiErrorMessage(error, t) });
        } else {
            toast.error(apiErrorMessage(error, t));
        }
    };

    const onSuccess = (saved: Tag) => {
        toast.success(
            tag
                ? t.tagDialog.saved(saved.name)
                : t.tagDialog.created(saved.name),
        );
        onSaved?.(saved);
        onOpenChange(false);
    };

    const submit = form.handleSubmit((data) =>
        tag
            ? updateTag.mutate({ name: tag.name, data }, { onSuccess, onError })
            : createTag.mutate(data, { onSuccess, onError }),
    );

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>
                        {tag
                            ? t.tagDialog.editTitle(tag.name)
                            : t.tagDialog.title}
                    </DialogTitle>
                    <DialogDescription>
                        {t.tagDialog.description}
                    </DialogDescription>
                </DialogHeader>
                <Form {...form}>
                    <form
                        className="flex flex-col gap-5"
                        noValidate
                        // Rendered in a portal but still inside the setup
                        // form's React tree: keep the submit from bubbling.
                        onSubmit={(event) => {
                            event.stopPropagation();
                            void submit(event);
                        }}
                    >
                        <FormField
                            control={form.control}
                            name="name"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>{t.tagDialog.name}</FormLabel>
                                    <FormControl>
                                        <Input
                                            {...field}
                                            placeholder={
                                                t.tagDialog.namePlaceholder
                                            }
                                            autoFocus
                                        />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                        <FormField
                            control={form.control}
                            name="parentName"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>{t.tagDialog.parent}</FormLabel>
                                    <Select
                                        value={field.value ?? TOP_LEVEL}
                                        onValueChange={(value) =>
                                            field.onChange(
                                                value === TOP_LEVEL
                                                    ? null
                                                    : value,
                                            )
                                        }
                                    >
                                        <FormControl>
                                            <SelectTrigger className="w-full">
                                                <SelectValue />
                                            </SelectTrigger>
                                        </FormControl>
                                        <SelectContent>
                                            <SelectItem value={TOP_LEVEL}>
                                                {t.tagDialog.noParent}
                                            </SelectItem>
                                            {parents.map(
                                                ({ tag: option, depth }) => (
                                                    <SelectItem
                                                        key={option.name}
                                                        value={option.name}
                                                        style={{
                                                            paddingLeft: `${0.5 + depth}rem`,
                                                        }}
                                                    >
                                                        {option.name}
                                                    </SelectItem>
                                                ),
                                            )}
                                        </SelectContent>
                                    </Select>
                                    <FormDescription>
                                        {t.tagDialog.parentHelp}
                                    </FormDescription>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                        <FormField
                            control={form.control}
                            name="groupName"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>{t.tagDialog.group}</FormLabel>
                                    <FormControl>
                                        <Input
                                            name={field.name}
                                            ref={field.ref}
                                            onBlur={field.onBlur}
                                            list={listId}
                                            placeholder={
                                                t.tagDialog.groupPlaceholder
                                            }
                                            value={field.value ?? ""}
                                            onChange={(event) =>
                                                field.onChange(
                                                    event.target.value.trim() ===
                                                        ""
                                                        ? null
                                                        : event.target.value,
                                                )
                                            }
                                        />
                                    </FormControl>
                                    <datalist id={listId}>
                                        {groups.map((group) => (
                                            <option
                                                key={group.id}
                                                value={group.name}
                                            />
                                        ))}
                                    </datalist>
                                    <FormDescription>
                                        {t.tagDialog.groupHelp}
                                    </FormDescription>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                        <DialogFooter>
                            {onDelete && (
                                <Button
                                    type="button"
                                    variant="ghost"
                                    className="mr-auto text-destructive"
                                    onClick={onDelete}
                                >
                                    <Trash2Icon />
                                    {t.tagDialog.delete}
                                </Button>
                            )}
                            <Button
                                type="button"
                                variant="ghost"
                                onClick={() => onOpenChange(false)}
                            >
                                {t.common.cancel}
                            </Button>
                            <Button type="submit" disabled={pending}>
                                {pending && (
                                    <Loader2Icon className="animate-spin" />
                                )}
                                {tag ? t.tagDialog.save : t.tagDialog.submit}
                            </Button>
                        </DialogFooter>
                    </form>
                </Form>
            </DialogContent>
        </Dialog>
    );
};
