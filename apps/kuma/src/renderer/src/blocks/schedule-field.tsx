import type { Schedule } from "#/utils/format";
import { DAYS, parseSchedule, toCron } from "#/utils/format";
import { Input } from "@monsieurtis/ui/components/input";
import {
    NativeSelect,
    NativeSelectOption,
} from "@monsieurtis/ui/components/native-select";
import { useState } from "react";

/** A schedule, kept as a cron expression. */
export const ScheduleField = ({
    cron,
    onChange,
}: {
    cron: string;
    onChange: (cron: string) => void;
}) => {
    const [schedule, setSchedule] = useState(() => parseSchedule(cron));
    const update = (change: Partial<Schedule>) => {
        const next = { ...schedule, ...change };
        next.cron = toCron(next);
        setSchedule(next);
        onChange(next.cron);
    };
    return (
        <div className="flex flex-wrap items-center gap-2">
            <NativeSelect
                aria-label="Repeat"
                value={schedule.every}
                onChange={(e) =>
                    update({ every: e.target.value as Schedule["every"] })
                }
            >
                <NativeSelectOption value="hour">Every hour</NativeSelectOption>
                <NativeSelectOption value="day">Every day</NativeSelectOption>
                <NativeSelectOption value="weekday">
                    Monday to Friday
                </NativeSelectOption>
                <NativeSelectOption value="week">Every week</NativeSelectOption>
                <NativeSelectOption value="custom">Cron</NativeSelectOption>
            </NativeSelect>
            {schedule.every === "week" && (
                <NativeSelect
                    aria-label="Day"
                    value={schedule.day}
                    onChange={(e) => update({ day: Number(e.target.value) })}
                >
                    {DAYS.map((day, i) => (
                        <NativeSelectOption key={day} value={i}>
                            {day}
                        </NativeSelectOption>
                    ))}
                </NativeSelect>
            )}
            {schedule.every === "custom" ? (
                <Input
                    aria-label="Cron expression"
                    className="w-44 font-mono"
                    value={schedule.cron}
                    onChange={(e) => update({ cron: e.target.value })}
                />
            ) : (
                <Input
                    type="time"
                    aria-label="Time"
                    className="w-32"
                    value={schedule.time}
                    onChange={(e) =>
                        e.target.value && update({ time: e.target.value })
                    }
                />
            )}
        </div>
    );
};
