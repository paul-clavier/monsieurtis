import { useI18n } from "@/i18n/i18n";
import type { Messages } from "@/i18n/messages";
import {
    InputGroup,
    InputGroupAddon,
    InputGroupInput,
    InputGroupText,
} from "@monsieurtis/ui/components/input-group";
import type { Ref } from "react";

interface MinutesInputProps {
    name: string;
    value: unknown;
    onChange: (value: number) => void;
    onBlur: () => void;
    ref?: Ref<HTMLInputElement>;
    "aria-invalid"?: boolean;
}

/** Whole minutes, with a "min" suffix. Empty reads as `NaN` (invalid). */
export const MinutesInput = ({
    name,
    value,
    onChange,
    onBlur,
    ref,
    ...rest
}: MinutesInputProps) => {
    const { t } = useI18n();
    const number = Number(value);
    return (
        <InputGroup>
            <InputGroupInput
                type="number"
                min={0}
                step={5}
                inputMode="numeric"
                name={name}
                ref={ref}
                onBlur={onBlur}
                aria-invalid={rest["aria-invalid"]}
                value={value === "" || Number.isNaN(number) ? "" : number}
                onChange={(event) => onChange(event.target.valueAsNumber)}
            />
            <InputGroupAddon align="inline-end">
                <InputGroupText>{t.form.minutes}</InputGroupText>
            </InputGroupAddon>
        </InputGroup>
    );
};

/** The short label of a setup's duration field. */
export const durationLabel = (
    field: "cookingDuration" | "heatingDuration" | "restDuration",
    t: Messages,
): string =>
    ({
        cookingDuration: t.form.cookingShort,
        heatingDuration: t.form.heatingShort,
        restDuration: t.form.restShort,
    })[field];
