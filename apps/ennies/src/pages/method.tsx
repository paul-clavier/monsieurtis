import { day } from "../blocks/components/format.ts";
import type { DossierSummary } from "../domain/dossier.entity.ts";
import { useData } from "../hooks/use-data.ts";

const link = "text-primary underline underline-offset-2";

export const Method = () => {
    const index = useData<{ date: string; bills: DossierSummary[] }>("index");
    const lawDate = index && "data" in index ? index.data.date : null;
    return (
        <main className="mx-auto max-w-2xl space-y-6 px-4 py-10 text-base/7 sm:px-6">
            <h1 className="text-2xl font-semibold tracking-tight">Méthodo</h1>
            <p>Le site est reconstruit chaque nuit, en quatre étapes.</p>
            <ol className="list-decimal space-y-4 pl-5 marker:text-muted-foreground">
                <li>
                    <h2 className="font-semibold">
                        Projets, propositions, amendements, votes et députés
                    </h2>
                    <p>
                        Les fichiers officiels de l’
                        <a
                            className={link}
                            href="https://data.assemblee-nationale.fr"
                        >
                            Assemblée nationale
                        </a>{" "}
                        sont téléchargés à nouveau. Un nouveau texte ou un
                        nouveau vote apparaît donc tout seul, une fois publié.
                    </p>
                </li>
                <li>
                    <h2 className="font-semibold">Texte de chaque version</h2>
                    <p>
                        Il est lu une seule fois sur le site de l’Assemblée,
                        puis gardé. Tant qu’il n’est pas publié, il est
                        redemandé chaque nuit.
                    </p>
                </li>
                <li>
                    <h2 className="font-semibold">Lois et codes en vigueur</h2>
                    <p>
                        Ils viennent de la base LEGI, dans l’édition que l’État
                        publie sur{" "}
                        <a
                            className={link}
                            href="https://huggingface.co/datasets/AgentPublic/legi"
                        >
                            Hugging Face
                        </a>
                        .
                        {lawDate &&
                            ` Celle utilisée aujourd’hui date du ${day(lawDate)} : une loi plus récente n’y est pas encore.`}
                    </p>
                </li>
                <li>
                    <h2 className="font-semibold">Calcul des articles</h2>
                    <p>
                        Ennies applique les instructions de chaque texte aux
                        articles de loi, avec des règles et sans IA, puis
                        remplace l’ancien site. Une instruction qui n’est pas
                        comprise est signalée sur la page du texte.
                    </p>
                </li>
            </ol>
        </main>
    );
};
