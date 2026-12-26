/** The codes in force, as bills name them. */
const CODES = [
    "code civil",
    "code de commerce",
    "code de justice administrative",
    "code de justice militaire",
    "code de l’action sociale et des familles",
    "code de l’artisanat",
    "code de l’aviation civile",
    "code de l’éducation",
    "code de l’énergie",
    "code de l’entrée et du séjour des étrangers et du droit d’asile",
    "code de l’environnement",
    "code de l’expropriation pour cause d’utilité publique",
    "code de l’organisation judiciaire",
    "code de l’urbanisme",
    "code de la commande publique",
    "code de la consommation",
    "code de la construction et de l’habitation",
    "code de la défense",
    "code de la justice pénale des mineurs",
    "code de la mutualité",
    "code de la propriété intellectuelle",
    "code de la recherche",
    "code de la route",
    "code de la santé publique",
    "code de la sécurité intérieure",
    "code de la sécurité sociale",
    "code de la voirie routière",
    "code de procédure civile",
    "code de procédure pénale",
    "code des assurances",
    "code des communes",
    "code des douanes",
    "code des impositions sur les biens et services",
    "code des instruments monétaires et des médailles",
    "code des juridictions financières",
    "code des pensions civiles et militaires de retraite",
    "code des pensions militaires d’invalidité et des victimes de guerre",
    "code des ports maritimes",
    "code des postes et des communications électroniques",
    "code des procédures civiles d’exécution",
    "code des relations entre le public et l’administration",
    "code des transports",
    "code du cinéma et de l’image animée",
    "code du domaine de l’État",
    "code du domaine public fluvial et de la navigation intérieure",
    "code du patrimoine",
    "code du service national",
    "code du sport",
    "code du tourisme",
    "code du travail",
    "code du travail maritime",
    "code électoral",
    "code forestier",
    "code général de la fonction publique",
    "code général de la propriété des personnes publiques",
    "code général des collectivités territoriales",
    "code général des impôts",
    "code minier",
    "code monétaire et financier",
    "code pénal",
    "code pénitentiaire",
    "code rural et de la pêche maritime",
    "livre des procédures fiscales",
];

export const slug = (text: string): string =>
    text
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[^a-z\d]+/g, "_");

/** A code, or a law or an ordinance that is outside of them. */
export interface LawText {
    id: string;
    name: string;
}

const KNOWN: LawText[] = CODES.map((name) => ({ id: slug(name), name })).sort(
    (a, b) => b.id.length - a.id.length,
);
const NAMED =
    /\b(?:code |livre des procédures fiscales|(loi|ordonnance)(?: organique| constitutionnelle)? n° ?(\d{2,4}-\d+))|(?<=de |à )la Constitution/gi;

/** Every text of law that is named, in order. */
export const findTexts = (text: string): LawText[] =>
    [...text.matchAll(NAMED)].flatMap((match) => {
        const [all, kind, number] = match;
        if (number) {
            const id = `${kind!.toLowerCase()}_${number}`;
            return [{ id, name: `${kind!.toLowerCase()} n° ${number}` }];
        }
        if (/constitution/i.test(all))
            return [{ id: "constitution", name: "Constitution" }];
        const here = `${slug(text.slice(match.index, match.index + 120))}_`;
        return KNOWN.find(({ id }) => here.startsWith(`${id}_`)) ?? [];
    });

/** "L. 3262-1" → "L3262-1": sources don't agree on spaces and points. */
export const articleKey = (number: string): string =>
    number
        .replace(/[\s.]/g, "")
        .replace(/-$/, "")
        .toUpperCase()
        // Laws have an "article 1er" that LEGI numbers 1.
        .replace(/^1ER$/, "1");

export const SUFFIX = String.raw`bis|ter|quater|quinquies|sexies|septies|octies|nonies|decies|undecies|duodecies|terdecies|quaterdecies|quindecies|sexdecies|septdecies|octodecies|novodecies|vicies|unvicies|duovicies|tervicies|quatervicies|quinvicies|sexvicies`;
export const ARTICLE_NUMBER = String.raw`(?:(?:LO|[LRD])\.? ?(?:O\. ?)?)?\d+(?:-\d+)*(?:er)?(?: (?:${SUFFIX}|[A-Z]{1,3})(?![\p{L}’]|\. ?\d))*(?:-\d+(?![\p{L}\d]))*`;

/** The numbers of the articles of law that a text names. */
export const articleReferences = (text: string): string[] =>
    [
        ...text.matchAll(
            new RegExp(
                String.raw`(?:\b[Aa]rticles? |(?<=\d[^«»]{0,40}(?:, | et | à ))(?=[LRD]\. ))(${ARTICLE_NUMBER})`,
                "gu",
            ),
        ),
    ].map(([, number]) => articleKey(number!));

export const lawKey = (text: string, number: string): string =>
    `${text}/${articleKey(number)}`;
