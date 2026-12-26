import type { Group, Person, Vote } from "../../src/domain/dossier.entity.ts";
import { tidy } from "../../src/domain/text.ts";
import type { Raw } from "./raw.ts";
import { AN, list, string } from "./raw.ts";

/** The Assemblée's files still have the first names of the Sénat's groups. */
const SENATE: Record<string, string> = {
    UMPPO: "LR",
    SOCPO: "SER",
    UCPOL: "UC",
};

export const mapGroup = (organe: Raw): Group => ({
    id: organe.uid,
    name: organe.libelle,
    short:
        SENATE[organe.libelleAbrev] ??
        (string(organe.libelleAbrev) || organe.libelle),
    color: string(organe.couleurAssociee) || "#8a8f9c",
});

export const mapPerson = (acteur: Raw): Person => {
    const id = acteur.uid["#text"] as string;
    const mandates = list(acteur.mandats?.mandat);
    const current = (type: string) =>
        mandates.find((m) => m.typeOrgane === type && !string(m.dateFin)) ??
        mandates.find((m) => m.typeOrgane === type);
    const deputy = current("ASSEMBLEE");
    const senator = current("SENAT");
    const sits = (mandate: Raw) => mandate && !string(mandate.dateFin);
    const role = sits(senator)
        ? "senateur"
        : deputy
          ? "depute"
          : senator
            ? "senateur"
            : "autre";
    const { prenom, nom } = acteur.etatCivil.ident;
    return {
        id,
        name: `${prenom} ${nom}`,
        role,
        groupId:
            string(
                current(role === "senateur" ? "GROUPESENAT" : "GP")?.organes
                    ?.organeRef,
            ) || null,
        photo:
            role === "depute"
                ? `${AN}/static/tribun/17/photos/carre/${id.slice(2)}.jpg`
                : null,
    };
};

const ballot = (votes: Raw) => ({
    for: Number(votes.pour),
    against: Number(votes.contre),
    abstained: Number(votes.abstentions),
});

export const mapVote = (raw: Raw): Vote => ({
    id: raw.uid,
    number: raw.numero,
    date: raw.dateScrutin,
    title: tidy(raw.titre)
        .replace(
            / (?:de la|du|à la|au) (?:proposition|projet) de loi .*?(?: \((.*)\))?\.?$/,
            (_, reading?: string) => (reading ? ` (${reading})` : ""),
        )
        .replace(/^l’ensemble/, "Ensemble du texte")
        .replace(/^l’/, "")
        .replace(/^./, (letter) => letter.toUpperCase()),
    adopted: raw.sort.code === "adopté",
    ...ballot(raw.syntheseVote.decompte),
    groups: list(raw.ventilationVotes.organe.groupes.groupe).map((group) => ({
        groupId: group.organeRef,
        members: Number(group.nombreMembresGroupe),
        ...ballot(group.vote.decompteVoix),
    })),
    url: `${AN}/17/scrutins/${raw.numero}`,
});
