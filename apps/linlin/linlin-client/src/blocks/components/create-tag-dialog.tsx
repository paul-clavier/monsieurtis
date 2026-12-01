import { ApiError } from "@/api/http";
import { useCreateTag } from "@/hooks/use-catalog-mutations";
import { apiErrorMessage, useI18n, useLocalizedResolver } from "@/i18n/i18n";
import { zodResolver } from "@hookform/resolvers/zod";
import type { Tag } from "@monsieurtis/linlin-interfaces/domain/tag.entity";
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
import { Loader2Icon } from "lucide-react";
import { useEffect, useId } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

interface CreateTagDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    /** Pre-fills the name, typically what was typed in the picker. */
    initialName: string;
    /** Existing categories, suggested for the new tag. */
    categories: string[];
    onCreated: (tag: Tag) => void;
}

export const CreateTagDialog = ({
    open,
    onOpenChange,
    initialName,
    categories,
    onCreated,
}: CreateTagDialogProps) => {
    const listId = useId();
    const createTag = useCreateTag();
    const { t } = useI18n();
    const resolver = useLocalizedResolver(zodResolver(TagCreate));
    const form = useForm<TagCreateInput, unknown, TagCreateDTO>({
        resolver,
        defaultValues: { name: initialName, categoryName: null },
    });

    useEffect(() => {
        if (open) form.reset({ name: initialName, categoryName: null });
    }, [open, initialName, form]);

    const submit = form.handleSubmit((data) =>
        createTag.mutate(data, {
            onSuccess: (tag) => {
                toast.success(t.tagDialog.created(tag.name));
                onCreated(tag);
                onOpenChange(false);
            },
            onError: (error) => {
                if (error instanceof ApiError && error.status === 409) {
                    form.setError("name", {
                        message: apiErrorMessage(error, t),
                    });
                } else {
                    toast.error(apiErrorMessage(error, t));
                }
            },
        }),
    );

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>{t.tagDialog.title}</DialogTitle>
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
                            name="categoryName"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>
                                        {t.tagDialog.category}
                                    </FormLabel>
                                    <FormControl>
                                        <Input
                                            name={field.name}
                                            ref={field.ref}
                                            onBlur={field.onBlur}
                                            list={listId}
                                            placeholder={
                                                t.tagDialog.categoryPlaceholder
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
                                        {categories.map((category) => (
                                            <option
                                                key={category}
                                                value={category}
                                            />
                                        ))}
                                    </datalist>
                                    <FormDescription>
                                        {t.tagDialog.categoryHelp}
                                    </FormDescription>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                        <DialogFooter>
                            <Button
                                type="button"
                                variant="ghost"
                                onClick={() => onOpenChange(false)}
                            >
                                {t.common.cancel}
                            </Button>
                            <Button
                                type="submit"
                                disabled={createTag.isPending}
                            >
                                {createTag.isPending && (
                                    <Loader2Icon className="animate-spin" />
                                )}
                                {t.tagDialog.submit}
                            </Button>
                        </DialogFooter>
                    </form>
                </Form>
            </DialogContent>
        </Dialog>
    );
};
