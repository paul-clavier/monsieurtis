/** A paragraph. In a bill, `number` is the one printed in the margin, which amendments quote. */
export interface Alinea {
    number: number | null;
    text: string;
}

export interface LawArticle {
    id: string;
    /** The id of its code or law, and its name. */
    text: string;
    textName: string;
    number: string;
    since: string;
    /** Where it is in its code: "Livre II", "Titre VI"… */
    path: string[];
    alineas: string[];
}

export interface BillArticle {
    title: string;
    alineas: Alinea[];
}

export type VersionStage = "depot" | "commission" | "adopte" | "senat" | "cmp";

export interface BillVersion {
    id: string;
    stage: VersionStage;
    label: string;
    number: string;
    date: string;
    url: string;
    articles: BillArticle[];
    /** Who signed the adopted amendments behind it, by article of law. */
    contributors: Record<string, string[]>;
}

/** What a list of amendments shows. */
export interface Amendment {
    id: string;
    versionId: string;
    number: string;
    /** Set for a sub-amendment: the amendment whose text it changes. */
    amends: string | null;
    /** The article it changes, or the one it comes before or after. */
    articleTitle: string;
    position: "in" | "before" | "after";
    /** Null for the Government or a committee, which `author` names. */
    authorId: string | null;
    groupId: string | null;
    author: string;
    cosigners: number;
    voteId: string | null;
    fate: string;
    /** The file that has its words, or none if they are not published. */
    file: number | null;
}

export interface AmendmentWords {
    dispositif: string[];
    summary: string[];
}
export type FullAmendment = Amendment & AmendmentWords;

export interface Group {
    id: string;
    name: string;
    short: string;
    color: string;
}

export interface Person {
    id: string;
    name: string;
    role: "depute" | "senateur" | "autre";
    groupId: string | null;
    photo: string | null;
}

export interface Ballot {
    for: number;
    against: number;
    abstained: number;
}

export interface Vote extends Ballot {
    id: string;
    number: string;
    date: string;
    title: string;
    adopted: boolean;
    groups: (Ballot & { groupId: string; members: number })[];
    url: string;
}

export interface Step {
    date: string;
    kind:
        | "depot"
        | "urgence"
        | "rapporteur"
        | "commission"
        | "vote"
        | "cmp"
        | "promulgation";
    label: string;
    result: "adopte" | "modifie" | "rejete" | null;
    personIds: string[];
    voteId: string | null;
    versionId: string | null;
}

/** A reading in one chamber, the joint committee, or the promulgation. */
export interface Stage {
    id: string;
    chamber: "assemblee" | "senat" | "cmp" | "promulgation";
    label: string;
    steps: Step[];
}

export type DossierStatus =
    | "deposee"
    | "discussion"
    | "rejetee"
    | "definitive"
    | "promulguee";

export interface Dossier {
    id: string;
    title: string;
    kind: string;
    status: DossierStatus;
    accelerated: boolean;
    url: string;
    /** The day of the law that the bill is compared to. */
    lawDate: string;
    /** Passed since: `lawDate` is then before it came into force. */
    enacted: boolean;
    authorIds: string[];
    rapporteurIds: string[];
    stages: Stage[];
    versions: BillVersion[];
    amendmentCount: number;
    votes: Vote[];
    people: Person[];
    groups: Group[];
    lawArticles: LawArticle[];
}

/** One line of the list of bills, with short names: there are thousands. */
export interface DossierSummary {
    id: string;
    title: string;
    kind: string;
    status: DossierStatus;
    author: string | null;
    photo: string | null;
    group: string | null;
    amendments: number;
    votes: number;
    /** Its last step, and its day. */
    step: string;
    date: string;
}
