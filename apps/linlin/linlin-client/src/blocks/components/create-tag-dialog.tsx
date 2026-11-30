import { ApiError } from "@/api/http";
import { useCreateTag } from "@/hooks/use-catalog-mutations";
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
    const form = useForm<TagCreateInput, unknown, TagCreateDTO>({
        resolver: zodResolver(TagCreate),
        defaultValues: { name: initialName, categoryName: null },
    });

    useEffect(() => {
        if (open) form.reset({ name: initialName, categoryName: null });
    }, [open, initialName, form]);

    const submit = form.handleSubmit((data) =>
        createTag.mutate(data, {
            onSuccess: (tag) => {
                toast.success(`Tag “${tag.name}” created`);
                onCreated(tag);
                onOpenChange(false);
            },
            onError: (error) => {
                if (error instanceof ApiError && error.status === 409) {
                    form.setError("name", { message: error.message });
                } else {
                    toast.error(error.message);
                }
            },
        }),
    );

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>New tag</DialogTitle>
                    <DialogDescription>
                        Tags are shared: everyone can use them once created.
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
                                    <FormLabel>Name</FormLabel>
                                    <FormControl>
                                        <Input
                                            {...field}
                                            placeholder="brunch"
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
                                    <FormLabel>Category</FormLabel>
                                    <FormControl>
                                        <Input
                                            name={field.name}
                                            ref={field.ref}
                                            onBlur={field.onBlur}
                                            list={listId}
                                            placeholder="Occasion, Cuisine…"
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
                                        Optional. Pick an existing one or name a
                                        new one.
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
                                Cancel
                            </Button>
                            <Button
                                type="submit"
                                disabled={createTag.isPending}
                            >
                                {createTag.isPending && (
                                    <Loader2Icon className="animate-spin" />
                                )}
                                Create tag
                            </Button>
                        </DialogFooter>
                    </form>
                </Form>
            </DialogContent>
        </Dialog>
    );
};
