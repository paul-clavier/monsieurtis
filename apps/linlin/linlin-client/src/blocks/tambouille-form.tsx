import { useI18n, useLocalizedResolver } from "@/i18n/i18n";
import { today } from "@/utils/format";
import { zodResolver } from "@hookform/resolvers/zod";
import type { Setup } from "@monsieurtis/linlin-interfaces/domain/setup.entity";
import type {
    TambouilleCreateDTO,
    TambouilleCreateInput,
} from "@monsieurtis/linlin-interfaces/dto/tambouille.dto";
import { TambouilleCreate } from "@monsieurtis/linlin-interfaces/dto/tambouille.dto";
import { Button } from "@monsieurtis/ui/components/button";
import {
    Form,
    FormControl,
    FormField,
    FormItem,
    FormLabel,
    FormMessage,
} from "@monsieurtis/ui/components/form";
import { Input } from "@monsieurtis/ui/components/input";
import { Loader2Icon } from "lucide-react";
import type { ReactNode } from "react";
import { useForm } from "react-hook-form";
import { SubSetupPicker } from "./components/sub-setup-picker";

interface TambouilleFormProps {
    initialValues?: TambouilleCreateInput;
    publicSetups: Setup[];
    privateSetups: Setup[];
    submitLabel: string;
    submitIcon: ReactNode;
    submitting: boolean;
    onSubmit: (values: TambouilleCreateDTO) => void;
    onCancel?: () => void;
}

/** Name, day and setups of a cook-up. */
export const TambouilleForm = ({
    initialValues,
    publicSetups,
    privateSetups,
    submitLabel,
    submitIcon,
    submitting,
    onSubmit,
    onCancel,
}: TambouilleFormProps) => {
    const { t } = useI18n();
    const resolver = useLocalizedResolver(zodResolver(TambouilleCreate));
    const form = useForm<TambouilleCreateInput, unknown, TambouilleCreateDTO>({
        resolver,
        defaultValues: initialValues ?? {
            name: "",
            date: today(),
            setupIds: [],
        },
    });

    return (
        <Form {...form}>
            <form
                className="flex flex-col gap-5"
                onSubmit={form.handleSubmit(onSubmit)}
                noValidate
            >
                <div className="grid gap-5 sm:grid-cols-[1fr_12rem]">
                    <FormField
                        control={form.control}
                        name="name"
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel>{t.commis.name}</FormLabel>
                                <FormControl>
                                    <Input
                                        placeholder={t.commis.namePlaceholder}
                                        {...field}
                                    />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                        )}
                    />
                    <FormField
                        control={form.control}
                        name="date"
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel>{t.commis.date}</FormLabel>
                                <FormControl>
                                    <Input type="date" {...field} />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                        )}
                    />
                </div>
                <FormField
                    control={form.control}
                    name="setupIds"
                    render={({ field }) => (
                        <FormItem>
                            <FormLabel>{t.commis.setups}</FormLabel>
                            <FormControl>
                                <SubSetupPicker
                                    publicSetups={publicSetups}
                                    privateSetups={privateSetups}
                                    value={field.value}
                                    onChange={field.onChange}
                                />
                            </FormControl>
                            <FormMessage />
                        </FormItem>
                    )}
                />
                <div className="flex flex-wrap justify-end gap-2">
                    {onCancel && (
                        <Button
                            type="button"
                            variant="ghost"
                            onClick={onCancel}
                            disabled={submitting}
                        >
                            {t.common.cancel}
                        </Button>
                    )}
                    <Button type="submit" size="lg" disabled={submitting}>
                        {submitting ? (
                            <Loader2Icon className="animate-spin" />
                        ) : (
                            submitIcon
                        )}
                        {submitLabel}
                    </Button>
                </div>
            </form>
        </Form>
    );
};
