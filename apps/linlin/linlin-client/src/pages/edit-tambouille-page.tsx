import { setupOptionsQueryOptions } from "@/api/setups";
import { tambouilleQueryOptions } from "@/api/tambouilles";
import { TambouilleForm } from "@/blocks/tambouille-form";
import { useUpdateTambouille } from "@/hooks/use-tambouille-mutations";
import { apiErrorMessage, useI18n } from "@/i18n/i18n";
import { Button } from "@monsieurtis/ui/components/button";
import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi, Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeftIcon, CheckIcon } from "lucide-react";
import { toast } from "sonner";

const route = getRouteApi("/commis/$tambouilleId_/edit");

export const EditTambouillePage = () => {
    const { tambouilleId } = route.useParams();
    const { t } = useI18n();
    const navigate = useNavigate();
    const { data: tambouille } = useSuspenseQuery(
        tambouilleQueryOptions(tambouilleId),
    );
    const { data: publicSetups } = useSuspenseQuery(
        setupOptionsQueryOptions("public"),
    );
    const { data: privateSetups } = useSuspenseQuery(
        setupOptionsQueryOptions("private"),
    );
    const update = useUpdateTambouille(tambouilleId);

    const back = () =>
        void navigate({
            to: "/commis/$tambouilleId",
            params: { tambouilleId },
        });

    return (
        <div className="mx-auto flex max-w-3xl flex-col gap-6">
            <Button variant="link" className="self-start px-0" asChild>
                <Link to="/commis/$tambouilleId" params={{ tambouilleId }}>
                    <ArrowLeftIcon />
                    {t.editPage.backTo(tambouille.name)}
                </Link>
            </Button>
            <article className="surface sheet flex flex-col gap-6">
                <header className="flex flex-col gap-2">
                    <p className="eyebrow">{t.editPage.eyebrow}</p>
                    <h1 className="heading">{tambouille.name}</h1>
                </header>
                <TambouilleForm
                    initialValues={{
                        name: tambouille.name,
                        date: tambouille.date,
                        setupIds: tambouille.setups.map((setup) => setup.id),
                    }}
                    publicSetups={publicSetups}
                    privateSetups={privateSetups}
                    submitLabel={t.tambouille.save}
                    submitIcon={<CheckIcon />}
                    submitting={update.isPending}
                    onCancel={back}
                    onSubmit={(values) =>
                        update.mutate(values, {
                            onSuccess: () => {
                                toast.success(t.editPage.saved(values.name));
                                back();
                            },
                            onError: (error) =>
                                toast.error(apiErrorMessage(error, t)),
                        })
                    }
                />
            </article>
        </div>
    );
};
