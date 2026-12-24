import { useSortableRows } from "@/hooks/use-sortable-rows";
import { ingredientLabel, unitLabel, useI18n } from "@/i18n/i18n";
import type { Setup } from "@monsieurtis/linlin-interfaces/domain/setup.entity";
import type { CookingStep } from "@monsieurtis/linlin-interfaces/domain/tambouille.entity";
import { Checkbox } from "@monsieurtis/ui/components/checkbox";
import { cn } from "@monsieurtis/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import {
    ChevronDownIcon,
    ExternalLinkIcon,
    GripVerticalIcon,
} from "lucide-react";
import { SetupMeta } from "./components/setup-meta";

const stepAnchor = (setupId: string) => `step-${setupId}`;

/** Links to other steps of the page. */
const StepLinks = ({
    label,
    setups,
    numbers,
}: {
    label: string;
    setups: Setup[];
    numbers: Map<string, number>;
}) =>
    setups.length === 0 ? null : (
        <p className="cooking-step-links">
            <span>{label}</span>
            {setups.map((setup) => (
                <a key={setup.id} href={`#${stepAnchor(setup.id)}`}>
                    {numbers.get(setup.id)}. {setup.label}
                </a>
            ))}
        </p>
    );

/**
 * Every setup to prepare, each with its details, in the order the cook chose
 * (components first by default).
 */
export const CookingSteps = ({
    steps,
    checked,
    toggle,
    move,
}: {
    steps: CookingStep[];
    /** Setup IDs of the steps done. */
    checked: Set<string>;
    toggle: (setupId: string, on: boolean) => void;
    /** Moves a step from one index to another. */
    move: (from: number, to: number) => void;
}) => {
    const { t, lang } = useI18n();
    const { rowProps, gripProps } = useSortableRows(
        steps.map((step) => step.setup.id),
        move,
    );
    const numbers = new Map(
        steps.map((step, index) => [step.setup.id, index + 1]),
    );

    return (
        <section>
            <h2 className="form-section-title">{t.tambouille.cooking}</h2>
            <ol className="cooking-steps">
                {steps.map((step, index) => {
                    const { setup } = step;
                    const done = checked.has(setup.id);
                    return (
                        <li
                            key={setup.id}
                            id={stepAnchor(setup.id)}
                            className="cooking-step"
                            data-done={done || undefined}
                            {...rowProps(index)}
                        >
                            <details>
                                <summary>
                                    <button
                                        className="ingredient-grip cooking-step-grip"
                                        aria-label={t.tambouille.reorder(
                                            setup.label,
                                        )}
                                        title={t.tambouille.reorder(
                                            setup.label,
                                        )}
                                        onClick={(event) =>
                                            event.preventDefault()
                                        }
                                        {...gripProps(index)}
                                    >
                                        <GripVerticalIcon />
                                    </button>
                                    <Checkbox
                                        checked={done}
                                        onClick={(event) =>
                                            event.stopPropagation()
                                        }
                                        onCheckedChange={(on) =>
                                            toggle(setup.id, on === true)
                                        }
                                        aria-label={t.tambouille.markDone(
                                            setup.label,
                                        )}
                                    />
                                    <span className="cooking-step-number">
                                        {index + 1}
                                    </span>
                                    <span className="cooking-step-title">
                                        <span className="font-medium">
                                            {setup.label}
                                        </span>
                                        {step.batches > 1 && (
                                            <span
                                                className="cooking-step-batches"
                                                title={t.tambouille.batchesTitle(
                                                    step.batches,
                                                )}
                                            >
                                                ×{step.batches}
                                            </span>
                                        )}
                                        {!step.picked && (
                                            <span className="cooking-step-kind">
                                                {t.tambouille.component}
                                            </span>
                                        )}
                                    </span>
                                    <ChevronDownIcon className="cooking-step-chevron" />
                                </summary>
                                <div className="cooking-step-body">
                                    <div className="flex flex-wrap items-center justify-between gap-3">
                                        <SetupMeta setup={setup} />
                                        <Link
                                            to="/setups/$setupId"
                                            params={{ setupId: setup.id }}
                                            className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
                                        >
                                            {t.tambouille.openSetup}
                                            <ExternalLinkIcon className="size-3" />
                                        </Link>
                                    </div>
                                    <StepLinks
                                        label={t.tambouille.with}
                                        setups={step.subSetups}
                                        numbers={numbers}
                                    />
                                    <StepLinks
                                        label={t.tambouille.for}
                                        setups={step.usedIn}
                                        numbers={numbers}
                                    />
                                    <div
                                        className={cn(
                                            "grid gap-6",
                                            step.ingredients.length > 0 &&
                                                "sm:grid-cols-[1fr_14rem]",
                                        )}
                                    >
                                        <div className="flex flex-col gap-4">
                                            {step.textBlocks.length === 0 && (
                                                <p className="prose-body">
                                                    {t.detail.noMethod}
                                                </p>
                                            )}
                                            {step.textBlocks.map((block) => (
                                                <div key={block.id}>
                                                    {block.title && (
                                                        <h3 className="eyebrow mb-1">
                                                            {block.title}
                                                        </h3>
                                                    )}
                                                    <p className="prose-body">
                                                        {block.body}
                                                    </p>
                                                </div>
                                            ))}
                                        </div>
                                        {step.ingredients.length > 0 && (
                                            <div>
                                                <h3 className="eyebrow mb-2">
                                                    {step.batches > 1
                                                        ? t.tambouille.ingredientsFor(
                                                              step.batches,
                                                          )
                                                        : t.detail.ingredients}
                                                </h3>
                                                <ul className="setup-links">
                                                    {step.ingredients.map(
                                                        (item) => (
                                                            <li
                                                                key={
                                                                    item.ingredientId
                                                                }
                                                            >
                                                                <span>
                                                                    {ingredientLabel(
                                                                        item.ingredient,
                                                                        lang,
                                                                    )}
                                                                </span>
                                                                <span className="leader" />
                                                                <span className="text-muted-foreground tabular-nums">
                                                                    {
                                                                        item.quantity
                                                                    }{" "}
                                                                    {unitLabel(
                                                                        item.unit,
                                                                        t,
                                                                    )}
                                                                </span>
                                                            </li>
                                                        ),
                                                    )}
                                                </ul>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </details>
                        </li>
                    );
                })}
            </ol>
        </section>
    );
};
