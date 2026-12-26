import type {
    Stage,
    Step,
    VersionStage,
} from "../../src/domain/dossier.entity.ts";
import type { Raw } from "./raw.ts";
import { list, string } from "./raw.ts";

export interface VersionSource {
    id: string;
    stage: VersionStage;
    label: string;
    date: string;
}

const NAMES = {
    assemblee: "Assemblée nationale",
    senat: "Sénat",
    cmp: "Commission mixte paritaire",
    promulgation: "Promulgation",
};

const chamberOf = (code: string): Stage["chamber"] =>
    code.startsWith("AN")
        ? "assemblee"
        : code.startsWith("SN")
          ? "senat"
          : code.startsWith("CMP")
            ? "cmp"
            : "promulgation";

const readingOf = (code: string): string => {
    if (/NLEC/.test(code)) return "nouvelle lecture";
    if (/LDEF/.test(code)) return "lecture définitive";
    if (/LUNI/.test(code)) return "lecture unique";
    const number = /\d/.exec(code)?.[0];
    return number ? `${number}${number === "1" ? "re" : "e"} lecture` : "";
};

const resultOf = (label: string): Step["result"] =>
    /rejet/i.test(label)
        ? "rejete"
        : /modifiée?/i.test(label) && !/sans modif/i.test(label)
          ? "modifie"
          : /adopt|accord/i.test(label) && !/désaccord/i.test(label)
            ? "adopte"
            : null;

const isBill = (id: unknown): id is string =>
    typeof id === "string" && /^(?:PION|PRJL)ANR5L17B(?:TC|TA)?\d+$/.test(id);

/** The way of a bill through both chambers, and the texts that it leaves on it. */
export const readPath = (
    raw: Raw,
): { stages: Stage[]; versions: VersionSource[] } => {
    const stages: Stage[] = [];
    const versions = new Map<string, VersionSource>();
    /** The last vote of the Sénat: the Assemblée prints its text again later. */
    let senate: Step | null = null;

    const visit = (act: Raw, stage: Stage, reading: string): void => {
        const code = string(act.codeActe);
        const date = string(act.dateActe).slice(0, 10);
        const conclusion = string(act.statutConclusion?.libelle);
        const texts = [
            act.texteAdopte,
            act.texteAssocie,
            ...list(act.textesAssocies?.texteAssocie).map(
                (t) => t.refTexteAssocie,
            ),
        ].filter(isBill);
        const push = (kind: Step["kind"], label: string): Step => {
            const step: Step = {
                date,
                kind,
                label,
                result: resultOf(conclusion),
                personIds: list(act.rapporteurs?.rapporteur).map(
                    (r) => r.acteurRef as string,
                ),
                voteId: string(list(act.voteRefs?.voteRef)[0]) || null,
                versionId: null,
            };
            if (date || step.personIds.length) stage.steps.push(step);
            return step;
        };
        const print = (
            step: Step,
            id: string | undefined,
            kind: VersionStage,
            label: string,
        ) => {
            if (!id || versions.has(id)) return;
            step.versionId = id;
            versions.set(id, {
                id,
                stage: kind,
                label,
                date: step.date || date,
            });
        };
        const late = /^(?:2|nouvelle|lecture déf)/.test(reading)
            ? ` (${reading})`
            : "";

        if (/-DEPOT$/.test(code)) {
            const [id] = texts;
            if (senate) {
                print(
                    senate,
                    id,
                    "senat",
                    `Voté par le Sénat${/2e|nouvelle/.test(readingOf(senateCode)) ? ` (${readingOf(senateCode)})` : ""}`,
                );
                senate = null;
            }
            if (stage.chamber !== "cmp") {
                const step = push("depot", "Dépôt");
                if (!versions.size) print(step, id, "depot", "Texte déposé");
            }
        } else if (/PROCACC$/.test(code))
            push("urgence", "Procédure accélérée");
        else if (/COM-FOND-NOMIN$/.test(code))
            push(
                "rapporteur",
                list(act.rapporteurs?.rapporteur).length > 1
                    ? "Rapporteurs nommés"
                    : "Rapporteur nommé",
            );
        else if (/COM-FOND-RAPPORT$/.test(code)) {
            const step = push("commission", "Texte de la commission");
            if (/BTC/.test(texts[0] ?? ""))
                print(step, texts[0], "commission", `Commission${late}`);
        } else if (/DEBATS(?:-AN|-SN)?-DEC$/.test(code)) {
            const joint = stage.chamber === "cmp";
            const step = push(
                "vote",
                !joint
                    ? "Vote en séance"
                    : /-AN-/.test(code)
                      ? "Vote de l’Assemblée"
                      : "Vote du Sénat",
            );
            if (stage.chamber === "senat")
                [senate, senateCode] = [step, stage.id];
            print(
                step,
                texts.find((id) => /BTA/.test(id)),
                "adopte",
                joint ? "Texte définitif" : `Voté par l’Assemblée${late}`,
            );
        } else if (code === "CMP-SAISIE") push("cmp", "Convocation");
        else if (
            code === "CMP-COM-RAPPORT-AN" &&
            texts[0] &&
            /BTC/.test(texts[0])
        )
            versions.set(texts[0], {
                id: texts[0],
                stage: "cmp",
                label: "Accord députés-sénateurs",
                date,
            });
        else if (code === "CMP-DEC") {
            const step = push("cmp", conclusion || "Décision");
            const accord = [...versions.values()].find(
                (v) => v.stage === "cmp",
            );
            if (accord) step.versionId = accord.id;
        } else if (code === "PROM-PUB") push("promulgation", "Promulgation");
        for (const child of list(act.actesLegislatifs?.acteLegislatif))
            visit(child, stage, reading);
    };
    let senateCode = "";

    for (const act of list(raw.actesLegislatifs?.acteLegislatif)) {
        const code = string(act.codeActe);
        const reading = readingOf(code);
        const chamber = chamberOf(code);
        const stage: Stage = {
            id: code,
            chamber,
            label:
                NAMES[chamber] +
                (reading && chamber !== "cmp" ? ` · ${reading}` : ""),
            steps: [],
        };
        visit(act, stage, reading);
        // A rapporteur of the Sénat has no date: named between the two steps around.
        stage.steps = stage.steps
            .map((step, i, all) => ({
                step,
                at: step.date || (all[i - 1]?.date ?? ""),
            }))
            .sort((a, b) => a.at.localeCompare(b.at))
            .map(({ step }) => step);
        if (stage.steps.length) stages.push(stage);
    }
    return { stages, versions: [...versions.values()] };
};
