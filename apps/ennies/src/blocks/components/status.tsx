import { Badge } from "@monsieurtis/ui/components/badge";
import {
    CheckIcon,
    CircleDotIcon,
    CircleSlashIcon,
    MinusIcon,
    StampIcon,
    XIcon,
} from "lucide-react";
import type { DossierStatus } from "../../domain/dossier.entity.ts";

export const STATUS = {
    deposee: {
        label: "Déposée",
        icon: MinusIcon,
        tone: "text-muted-foreground",
    },
    rejetee: {
        label: "Rejetée",
        icon: XIcon,
        tone: "border-removed/30 text-removed",
    },
    discussion: {
        label: "En discussion",
        icon: CircleDotIcon,
        tone: "border-primary/30 text-primary",
    },
    definitive: {
        label: "Adoptée définitivement",
        icon: CheckIcon,
        tone: "border-added/30 text-added",
    },
    promulguee: {
        label: "Promulguée",
        icon: StampIcon,
        tone: "border-added/30 text-added",
    },
};

export const StatusBadge = ({ status }: { status: DossierStatus }) => {
    const { label, icon: Icon, tone } = STATUS[status];
    return (
        <Badge variant="outline" className={`rounded-md ${tone}`}>
            <Icon />
            {label}
        </Badge>
    );
};

export const FateBadge = ({ fate }: { fate: string }) => {
    const [Icon, tone] =
        fate === "Adopté"
            ? [CheckIcon, "border-added/30 bg-added-line text-added"]
            : fate === "Rejeté"
              ? [XIcon, "border-removed/30 bg-removed-line text-removed"]
              : /Irrecevable/.test(fate)
                ? [CircleSlashIcon, "text-muted-foreground"]
                : [MinusIcon, "text-muted-foreground"];
    return (
        <Badge variant="outline" className={`rounded-md ${tone}`}>
            <Icon />
            {fate.replace("Irrecevable 40", "Irrecevable (art. 40)")}
        </Badge>
    );
};
