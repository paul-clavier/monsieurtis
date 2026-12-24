import { tambouillesQueryOptions } from "@/api/tambouilles";
import { TambouilleForm } from "@/blocks/tambouille-form";
import { TambouilleList } from "@/blocks/tambouille-list";
import { useCreateTambouille } from "@/hooks/use-tambouille-mutations";
import { apiErrorMessage, useI18n } from "@/i18n/i18n";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { CookingPotIcon } from "lucide-react";
import { toast } from "sonner";

/** Commis: pick setups, get a cook-up (tambouille) with its lists. */
export const CommisPage = () => {
    const { t } = useI18n();
    const navigate = useNavigate();
    const { data: tambouilles } = useSuspenseQuery(tambouillesQueryOptions());
    const create = useCreateTambouille();

    // Side by side from lg up: the new cook-up, then the past ones.
    return (
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <article className="surface sheet flex min-w-0 flex-col gap-6">
                <header className="flex flex-col gap-2">
                    <p className="eyebrow">{t.commis.eyebrow}</p>
                    <h1 className="heading">{t.commis.title}</h1>
                    <p className="text-sm text-muted-foreground">
                        {t.commis.intro}
                    </p>
                </header>
                <section className="form-panel">
                    <h2 className="form-panel-title">{t.commis.newTitle}</h2>
                    <TambouilleForm
                        submitLabel={t.commis.submit}
                        submitIcon={<CookingPotIcon />}
                        submitting={create.isPending}
                        onSubmit={(values) =>
                            create.mutate(values, {
                                onSuccess: ({ id }) => {
                                    toast.success(
                                        t.commis.created(values.name),
                                    );
                                    void navigate({
                                        to: "/commis/$tambouilleId",
                                        params: { tambouilleId: id },
                                    });
                                },
                                onError: (error) =>
                                    toast.error(apiErrorMessage(error, t)),
                            })
                        }
                    />
                </section>
            </article>
            <section className="surface sheet flex min-w-0 flex-col gap-4">
                <h2 className="form-section-title mb-0">
                    {t.commis.listTitle}
                </h2>
                <TambouilleList tambouilles={tambouilles} />
            </section>
        </div>
    );
};
