import {
    Avatar,
    AvatarFallback,
    AvatarImage,
} from "@monsieurtis/ui/components/avatar";
import type { Group, Person } from "../../domain/dossier.entity.ts";

export const PersonAvatar = ({
    person,
    size = "sm",
}: {
    person: Person;
    size?: "sm" | "default" | "lg";
}) => (
    <Avatar size={size} title={person.name} className="ring-2 ring-background">
        {person.photo && (
            <AvatarImage
                src={person.photo}
                alt=""
                loading="lazy"
                className="object-cover"
            />
        )}
        <AvatarFallback className="bg-secondary font-medium text-secondary-foreground group-data-[size=sm]/avatar:text-[0.625rem]">
            {person.name
                .split(/[\s-]/)
                .map((part) => part[0])
                .slice(0, 2)
                .join("")}
        </AvatarFallback>
    </Avatar>
);

export const GroupTag = ({
    group,
    full,
}: {
    group: Group | undefined;
    full?: boolean;
}) =>
    group ? (
        <span
            className="inline-flex items-center gap-1.5 text-xs text-muted-foreground"
            title={group.name}
        >
            <span
                className="size-2 shrink-0 rounded-full"
                style={{ background: group.color }}
            />
            {full ? group.name : group.short}
        </span>
    ) : null;

export const PersonLine = ({
    person,
    group,
}: {
    person: Person;
    group: Group | undefined;
}) => (
    <span className="inline-flex items-center gap-2">
        <PersonAvatar person={person} />
        <span className="text-sm">{person.name}</span>
        <GroupTag group={group} />
    </span>
);
