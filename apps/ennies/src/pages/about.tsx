import type { ReactNode } from "react";
import { day } from "../blocks/components/format.ts";
import type { DossierSummary } from "../domain/dossier.entity.ts";
import { useData } from "../hooks/use-data.ts";

const External = ({ to, children }: { to: string; children: ReactNode }) => (
    <a className="text-primary underline underline-offset-2" href={to}>
        {children}
    </a>
);

const Step = ({
    number,
    title,
    children,
}: {
    number: number;
    title: string;
    children: ReactNode;
}) => (
    <li className="flex gap-4 p-4 sm:p-5">
        <span
            aria-hidden
            className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground"
        >
            {number}
        </span>
        <div>
            <h3 className="font-semibold">{title}</h3>
            <p>{children}</p>
        </div>
    </li>
);

export const About = () => {
    const index = useData<{ date: string; bills: DossierSummary[] }>("index");
    const lawDate = index && "data" in index ? index.data.date : null;
    return (
        <main className="mx-auto max-w-3xl space-y-10 px-4 py-10 text-base/7 sm:px-6">
            <section className="space-y-3">
                <h1 className="text-2xl font-semibold tracking-tight">
                    À propos
                </h1>
                <p>
                    Ennies montre ce que devient la loi si un texte ou un
                    amendement est adopté. Ce n’est pas un site officiel : les
                    articles sont calculés et n’ont pas de valeur juridique.
                </p>
            </section>
            <section className="space-y-3">
                <h2 className="text-xl font-semibold tracking-tight">
                    Méthode
                </h2>
                <p>Le site est reconstruit chaque nuit, en quatre étapes.</p>
                <ol className="divide-y rounded-md border">
                    <Step
                        number={1}
                        title="Projets, propositions, amendements, votes et députés"
                    >
                        Les fichiers officiels de l’
                        <External to="https://data.assemblee-nationale.fr">
                            Assemblée nationale
                        </External>{" "}
                        sont téléchargés à nouveau. Un nouveau texte ou un
                        nouveau vote apparaît donc tout seul, une fois publié.
                    </Step>
                    <Step number={2} title="Texte de chaque version">
                        Il est lu une seule fois sur le site de l’Assemblée,
                        puis gardé. Tant qu’il n’est pas publié, il est
                        redemandé chaque nuit.
                    </Step>
                    <Step number={3} title="Lois et codes en vigueur">
                        Ils viennent de la base LEGI de la DILA (licence ouverte
                        2.0), dans l’édition que l’État publie sur{" "}
                        <External to="https://huggingface.co/datasets/AgentPublic/legi">
                            Hugging Face
                        </External>
                        .
                        {lawDate &&
                            ` Celle utilisée aujourd’hui date du ${day(lawDate)} : une loi plus récente n’y est pas encore.`}
                    </Step>
                    <Step number={4} title="Calcul des articles">
                        Ennies applique les instructions de chaque texte aux
                        articles de loi, avec des règles et sans IA. Une
                        instruction qui n’est pas comprise est signalée sur la
                        page du texte.
                    </Step>
                </ol>
            </section>
            <section className="space-y-3">
                <h2 className="text-xl font-semibold tracking-tight">
                    Fiabilité
                </h2>
                <p>
                    Pour les textes devenus lois, 70 % des articles calculés
                    sont identiques à la loi publiée. 17 % en diffèrent avec un
                    avertissement, et 13 % sans avertissement. Une autre loi
                    peut aussi avoir changé l’article entre-temps.
                </p>
            </section>
            <section className="space-y-3">
                <h2 className="text-xl font-semibold tracking-tight">LoiHub</h2>
                <p>
                    L’idée de lire une loi comme un dépôt de code vient de{" "}
                    <External to="https://github.com/tissad-101010/LoiHub">
                        LoiHub
                    </External>
                    , créé au{" "}
                    <External to="https://hackathon2026.assemblee-nationale.fr/defis/697ad7b3-eb72-4c26-b0a8-ecc841f17d61">
                        hackathon 2026 de l’Assemblée nationale
                    </External>
                    . Merci à son équipe.
                </p>
            </section>
        </main>
    );
};
