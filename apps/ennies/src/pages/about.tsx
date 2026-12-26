const link = "text-primary underline underline-offset-2";

export const About = () => (
    <main className="mx-auto max-w-2xl space-y-6 px-4 py-10 text-base/7 sm:px-6">
        <h1 className="text-2xl font-semibold tracking-tight">À propos</h1>
        <p>
            Ennies n’est pas un site officiel. Les textes sont calculés à partir
            des propositions de loi et des amendements, et n’ont pas de valeur
            juridique.
        </p>
        <section>
            <h2 className="font-semibold">Fiabilité</h2>
            <p>
                Pour les textes devenus lois, 70 % des articles calculés sont
                identiques à la loi publiée. 17 % en diffèrent avec un
                avertissement, et 13 % sans avertissement. Une autre loi peut
                aussi avoir changé l’article entre-temps.
            </p>
        </section>
        <section>
            <h2 className="font-semibold">LoiHub</h2>
            <p>
                L’idée de lire une loi comme un dépôt de code vient de{" "}
                <a
                    className={link}
                    href="https://github.com/tissad-101010/LoiHub"
                >
                    LoiHub
                </a>
                , créé au{" "}
                <a
                    className={link}
                    href="https://hackathon2026.assemblee-nationale.fr/defis/697ad7b3-eb72-4c26-b0a8-ecc841f17d61"
                >
                    hackathon 2026 de l’Assemblée nationale
                </a>
                . Merci à son équipe.
            </p>
        </section>
        <section>
            <h2 className="font-semibold">Données</h2>
            <ul>
                <li>
                    <a
                        className={link}
                        href="https://data.assemblee-nationale.fr"
                    >
                        Assemblée nationale
                    </a>{" "}
                    : textes, amendements, votes, députés
                </li>
                <li>
                    <a
                        className={link}
                        href="https://huggingface.co/datasets/AgentPublic/legi"
                    >
                        LEGI (DILA)
                    </a>{" "}
                    : lois et codes, licence ouverte 2.0
                </li>
            </ul>
        </section>
    </main>
);
