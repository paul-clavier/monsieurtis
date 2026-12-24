import type { Schedule } from "#/utils/format";
import {
    dateTime,
    DAYS,
    MINUTES,
    ordinal,
    parseSchedule,
    toCron,
} from "#/utils/format";
import { Input } from "@monsieurtis/ui/components/input";
import {
    NativeSelect,
    NativeSelectOption,
} from "@monsieurtis/ui/components/native-select";
import { Cron } from "croner";
import { useState } from "react";

const EVERY: Record<Schedule["every"], string> = {
    minutes: "Every few minutes",
    hour: "Every hour",
    day: "Every day",
    weekday: "Monday to Friday",
    week: "Every week",
    month: "Every month",
    custom: "Custom (cron)",
};

export const nextTime = (cron: string): Date | null => {
    try {
        return new Cron(cron).nextRun();
    } catch {
        return null;
    }
};

/** A schedule, kept as a cron expression. */
export const ScheduleField = ({
    cron,
    onChange,
}: {
    cron: string;
    onChange: (cron: string) => void;
}) => {
    const [schedule, setSchedule] = useState(() => parseSchedule(cron));
    const { every } = schedule;
    const update = (change: Partial<Schedule>) => {
        const next = { ...schedule, ...change };
        next.cron = toCron(next);
        setSchedule(next);
        onChange(next.cron);
    };
    const next = nextTime(schedule.cron);
    return (
        <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2">
                <NativeSelect
                    aria-label="Repeat"
                    value={every}
                    onChange={(e) =>
                        update({ every: e.target.value as Schedule["every"] })
                    }
                >
                    {Object.entries(EVERY).map(([value, label]) => (
                        <NativeSelectOption key={value} value={value}>
                            {label}
                        </NativeSelectOption>
                    ))}
                </NativeSelect>
                {every === "minutes" && (
                    <NativeSelect
                        aria-label="Minutes"
                        value={schedule.minutes}
                        onChange={(e) =>
                            update({ minutes: Number(e.target.value) })
                        }
                    >
                        {MINUTES.map((minutes) => (
                            <NativeSelectOption key={minutes} value={minutes}>
                                {minutes} minutes
                            </NativeSelectOption>
                        ))}
                    </NativeSelect>
                )}
                {every === "week" && (
                    <NativeSelect
                        aria-label="Day"
                        value={schedule.day}
                        onChange={(e) =>
                            update({ day: Number(e.target.value) })
                        }
                    >
                        {DAYS.map((day, i) => (
                            <NativeSelectOption key={day} value={i}>
                                {day}
                            </NativeSelectOption>
                        ))}
                    </NativeSelect>
                )}
                {every === "month" && (
                    <NativeSelect
                        aria-label="Day of the month"
                        value={schedule.date}
                        onChange={(e) =>
                            update({ date: Number(e.target.value) })
                        }
                    >
                        {/* Every month has these. */}
                        {Array.from({ length: 28 }, (_, i) => i + 1).map(
                            (date) => (
                                <NativeSelectOption key={date} value={date}>
                                    The {ordinal(date)}
                                </NativeSelectOption>
                            ),
                        )}
                    </NativeSelect>
                )}
                {every === "custom" && (
                    <Input
                        aria-label="Cron expression"
                        aria-invalid={!next}
                        className="w-44 font-mono"
                        placeholder="0 9 * * *"
                        value={schedule.cron}
                        onChange={(e) => update({ cron: e.target.value })}
                    />
                )}
                {every !== "custom" && every !== "minutes" && (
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
            <p className="text-sm text-muted-foreground">
                {next
                    ? `Next: ${dateTime(next.getTime())}`
                    : "This schedule never runs: minute, hour, day, month, weekday"}
            </p>
        </div>
    );
};
