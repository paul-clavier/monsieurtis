import { tambouilleQueryOptions } from "@/api/tambouilles";
import { CookingSteps } from "@/blocks/cooking-steps";
import { ShoppingList } from "@/blocks/shopping-list";
import { useChecklist } from "@/hooks/use-checklist";
import { useStoredOrder } from "@/hooks/use-stored-order";
import { useDeleteTambouille } from "@/hooks/use-tambouille-mutations";
import { apiErrorMessage, useI18n } from "@/i18n/i18n";
import { formatDay, formatDuration } from "@/utils/format";
import type { CookingStep } from "@monsieurtis/linlin-interfaces/domain/tambouille.entity";
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@monsieurtis/ui/components/alert-dialog";
import { Button } from "@monsieurtis/ui/components/button";
import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi, Link, useNavigate } from "@tanstack/react-router";
import {
    ArrowLeftIcon,
    ClockIcon,
    FlameIcon,
    Loader2Icon,
    PencilIcon,
    PrinterIcon,
    Trash2Icon,
} from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

const route = getRouteApi("/commis/$tambouilleId");

const sumDurations = (
    steps: CookingStep[],
    field: "cookingDuration" | "heatingDuration",
): number => steps.reduce((sum, step) => sum + step.setup[field], 0);

export const TambouillePage = () => {
    const { tambouilleId } = route.useParams();
    const { data: tambouille } = useSuspenseQuery(
        tambouilleQueryOptions(tambouilleId),
    );
    const { t, lang } = useI18n();
    const navigate = useNavigate();
    const remove = useDeleteTambouille();
    const [deleting, setDeleting] = useState(false);
    const { plan } = tambouille;
    const { checked, toggle } = useChecklist(
        `linlin.tambouille.${tambouille.id}.cooking`,
    );
    const setupIds = useMemo(
        () => plan.cooking.map((step) => step.setup.id),
        [plan.cooking],
    );
    const { order, move } = useStoredOrder(
        `linlin.tambouille.${tambouille.id}.order`,
        setupIds,
    );
    const stepsById = new Map(
        plan.cooking.map((step) => [step.setup.id, step]),
    );
    const steps = order.flatMap((id) => stepsById.get(id) ?? []);
    const handsOn = sumDurations(steps, "cookingDuration");
    const onHeat = sumDurations(steps, "heatingDuration");
    const toDo = steps.filter((step) => !checked.has(step.setup.id));
    const anyDone = toDo.length < steps.length;
    const handsOnLeft = sumDurations(toDo, "cookingDuration");
    const onHeatLeft = sumDurations(toDo, "heatingDuration");

    const confirmDelete = () =>
        remove.mutate(tambouille.id, {
            onSuccess: () => {
                toast.success(t.tambouille.deleted(tambouille.name));
                void navigate({ to: "/commis" });
            },
            onError: (error) => toast.error(apiErrorMessage(error, t)),
        });

    return (
        <div className="flex flex-col gap-6">
            <Button
                variant="link"
                className="self-start px-0 print:hidden"
                asChild
            >
                <Link to="/commis">
                    <ArrowLeftIcon />
                    {t.tambouille.back}
                </Link>
            </Button>
            <article className="surface sheet">
                <header className="flex flex-col items-center gap-3 text-center">
                    <p className="eyebrow">
                        {formatDay(tambouille.date, lang)}
                    </p>
                    <h1 className="heading">{tambouille.name}</h1>
                    {plan.cooking.length > 0 && (
                        <dl className="setup-meta justify-center">
                            <div title={t.meta.cookingDuration}>
                                <dt className="sr-only">
                                    {t.meta.cookingDuration}
                                </dt>
                                <dd>
                                    <ClockIcon />
                                    {formatDuration(handsOn)}
                                </dd>
                            </div>
                            {onHeat > 0 && (
                                <div title={t.meta.heatingDuration}>
                                    <dt className="sr-only">
                                        {t.meta.heatingDuration}
                                    </dt>
                                    <dd>
                                        <FlameIcon />
                                        {formatDuration(onHeat)}
                                    </dd>
                                </div>
                            )}
                            <div>
                                <dd>
                                    {t.tambouille.stepCount(
                                        plan.cooking.length,
                                    )}
                                </dd>
                            </div>
                        </dl>
                    )}
                    {anyDone && (
                        <dl
                            className="setup-meta tambouille-left justify-center"
                            aria-live="polite"
                        >
                            <div>
                                <dt>{t.tambouille.left}</dt>
                            </div>
                            <div title={t.meta.cookingDuration}>
                                <dt className="sr-only">
                                    {t.meta.cookingDuration}
                                </dt>
                                <dd>
                                    <ClockIcon />
                                    {formatDuration(handsOnLeft)}
                                </dd>
                            </div>
                            {onHeat > 0 && (
                                <div title={t.meta.heatingDuration}>
                                    <dt className="sr-only">
                                        {t.meta.heatingDuration}
                                    </dt>
                                    <dd>
                                        <FlameIcon />
                                        {formatDuration(onHeatLeft)}
                                    </dd>
                                </div>
                            )}
                            <div>
                                <dd>{t.tambouille.stepCount(toDo.length)}</dd>
                            </div>
                        </dl>
                    )}
                    <div className="flex flex-wrap justify-center gap-2 print:hidden">
                        <Button size="sm" variant="outline" asChild>
                            <Link
                                to="/commis/$tambouilleId/edit"
                                params={{ tambouilleId: tambouille.id }}
                            >
                                <PencilIcon />
                                {t.tambouille.edit}
                            </Link>
                        </Button>
                        <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                                // Print every step's details, not just the open ones.
                                document
                                    .querySelectorAll<HTMLDetailsElement>(
                                        ".cooking-step details",
                                    )
                                    .forEach((details) => {
                                        details.open = true;
                                    });
                                window.print();
                            }}
                        >
                            <PrinterIcon />
                            {t.tambouille.print}
                        </Button>
                        <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setDeleting(true)}
                        >
                            <Trash2Icon />
                            {t.tambouille.delete}
                        </Button>
                    </div>
                </header>

                {plan.cooking.length === 0 ? (
                    <p className="eyebrow mt-10 text-center">
                        {t.tambouille.noSetups}
                    </p>
                ) : (
                    <div className="tambouille-grid">
                        <aside className="flex flex-col gap-8">
                            <ShoppingList
                                tambouilleId={tambouille.id}
                                title={t.tambouille.shopping}
                                items={plan.shopping}
                                empty={t.tambouille.nothingToBuy}
                            />
                            <ShoppingList
                                tambouilleId={tambouille.id}
                                title={t.tambouille.pantry}
                                hint={t.tambouille.pantryHint}
                                items={plan.pantry}
                            />
                        </aside>
                        <CookingSteps
                            steps={steps}
                            checked={checked}
                            toggle={toggle}
                            move={move}
                        />
                    </div>
                )}
            </article>
            <AlertDialog
                open={deleting}
                onOpenChange={(open) => !remove.isPending && setDeleting(open)}
            >
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>
                            {t.tambouille.deleteTitle(tambouille.name)}
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                            {t.tambouille.deleteDescription}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={remove.isPending}>
                            {t.common.cancel}
                        </AlertDialogCancel>
                        <AlertDialogAction
                            disabled={remove.isPending}
                            onClick={(event) => {
                                event.preventDefault();
                                confirmDelete();
                            }}
                        >
                            {remove.isPending && (
                                <Loader2Icon className="animate-spin" />
                            )}
                            {t.tambouille.delete}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
};
