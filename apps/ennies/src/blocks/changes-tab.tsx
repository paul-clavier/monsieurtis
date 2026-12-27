import { useMemo } from "react";
import type { Subject } from "../domain/comparison.ts";
import { LAW_IN_FORCE, compare } from "../domain/comparison.ts";
import type { Amendment, Dossier } from "../domain/dossier.entity.ts";
import { typeset } from "../domain/text.ts";
import { useChosen } from "../hooks/use-amendments.ts";
import type { View } from "./article-diff.tsx";
import { ArticleDiff, FileIcon, Problems, Stat } from "./article-diff.tsx";
import type { Option } from "./compare-bar.tsx";
import { CompareBar } from "./compare-bar.tsx";
import { count } from "./components/format.ts";

/** The same version, without the chosen amendments. */
export const WITHOUT = "sans";

const oneOf = <T extends string>(
    value: string | null,
    options: readonly T[],
): T => options.find((option) => option === value) ?? options[0]!;

/** Beyond that, articles start closed: a finance bill changes hundreds. */
const MANY = 40;

export const ChangesTab = ({
    dossier,
    amendments,
    params,
    setParams,
}: {
    dossier: Dossier;
    amendments: Amendment[];
    params: URLSearchParams;
    setParams: (changes: Record<string, string | null>) => void;
}) => {
    const { versions } = dossier;
    const version =
        versions.find((v) => v.id === params.get("version")) ??
        versions[versions.length - 1]!;
    const chosenView = oneOf<View>(params.get("vue"), [
        "unifie",
        "cote",
        "texte",
    ]);
    const subject = oneOf<Subject>(params.get("objet"), ["loi", "projet"]);
    const chosenParam = params.get("amendements") ?? "";
    const chosen = useMemo(
        () => chosenParam.split(",").filter(Boolean),
        [chosenParam],
    );
    const chosenRows = useMemo(
        () => amendments.filter((a) => chosen.includes(a.id)),
        [amendments, chosen],
    );
    const words = useChosen(dossier, chosenRows);
    const since = params.get("depuis");
    const alone = chosen.length > 0 && since === WITHOUT;
    const without: Option = { value: WITHOUT, label: "Sans amendement" };
    // The law has one possible "before". Only a bill has older versions to
    // choose from, the one just before being the first choice.
    const befores: Option[] =
        subject === "loi"
            ? [
                  alone
                      ? without
                      : {
                            value: LAW_IN_FORCE,
                            label: dossier.enacted
                                ? "Ancienne loi"
                                : "Loi actuelle",
                        },
              ]
            : [
                  ...(chosen.length ? [without] : []),
                  ...versions
                      .slice(0, versions.indexOf(version))
                      .reverse()
                      .map((v) => ({ value: v.id, label: v.label })),
              ];
    const before = (befores.find((b) => b.value === since) ?? befores[0])
        ?.value;
    // The first version of a bill has nothing before it: it is only read.
    const view = before === undefined ? "texte" : chosenView;

    const { texts, standalone, missed, amendmentTraces } = useMemo(
        () =>
            compare(
                dossier,
                subject,
                {
                    versionId:
                        before === WITHOUT
                            ? version.id
                            : (before ?? LAW_IN_FORCE),
                    amendments: [],
                },
                { versionId: version.id, amendments: words.amendments },
                words.law,
            ),
        [dossier, subject, before, version.id, words],
    );
    const changed = texts.filter((t) => t.changed);
    const problems = [...amendmentTraces, ...missed].flatMap(
        ({ from, instruction, outcome }) =>
            outcome.status === "applied"
                ? []
                : [{ from, instruction, reason: outcome.reason }],
    );
    const contributors = (key: string) =>
        subject === "projet"
            ? []
            : (version.contributors[key] ?? []).flatMap(
                  (id) => dossier.people.find((p) => p.id === id) ?? [],
              );

    return (
        <div className="space-y-4">
            <CompareBar
                subject={subject}
                subjects={[
                    { value: "loi", label: "Loi modifiée" },
                    {
                        value: "projet",
                        label: /^projet/i.test(dossier.kind)
                            ? "Projet de loi"
                            : "Proposition de loi",
                    },
                ]}
                onSubject={(objet) =>
                    setParams({ objet, depuis: chosen.length ? WITHOUT : null })
                }
                before={before}
                befores={befores}
                onBefore={(depuis) => setParams({ depuis })}
                after={version.id}
                afters={versions.map((v) => ({ value: v.id, label: v.label }))}
                onAfter={(id) =>
                    setParams({ version: id, amendements: null, depuis: null })
                }
                amendments={amendments.filter(
                    (a) => a.versionId === version.id,
                )}
                chosen={chosen}
                onChosen={(ids) =>
                    setParams({
                        amendements: ids.join(","),
                        // The first question is what the amendment itself changes.
                        ...(ids.length
                            ? chosen.length
                                ? {}
                                : { depuis: WITHOUT }
                            : { depuis: null }),
                    })
                }
                alone={subject === "loi" && chosen.length ? alone : null}
                onAlone={(on) => setParams({ depuis: on ? WITHOUT : null })}
                view={before === undefined ? null : view}
                onView={(vue) => setParams({ vue })}
            />
            <div className="grid items-start gap-6 lg:grid-cols-[13rem_minmax(0,1fr)]">
                <nav
                    aria-label="Articles"
                    className="sticky top-4 max-h-[calc(100vh-2rem)] overflow-y-auto max-lg:hidden"
                >
                    <p
                        className="px-2 pb-2 text-sm text-muted-foreground"
                        aria-live="polite"
                    >
                        {count(changed.length, "article")}
                    </p>
                    <ul>
                        {changed.map((text) => (
                            <li key={text.key}>
                                <a
                                    href={`#${text.key}`}
                                    className="flex items-center gap-2 rounded-md px-2 py-1 text-sm hover:bg-accent"
                                >
                                    <FileIcon
                                        text={text}
                                        className="size-4 shrink-0"
                                    />
                                    <span className="truncate">
                                        {text.title.replace("Article ", "")}
                                    </span>
                                    <span className="ml-auto">
                                        <Stat text={text} />
                                    </span>
                                </a>
                            </li>
                        ))}
                    </ul>
                </nav>
                <div className="min-w-0 space-y-4">
                    {problems.length > 0 && (
                        <div className="overflow-hidden rounded-md border border-warning/30">
                            <Problems items={problems} />
                        </div>
                    )}
                    {changed.map((text) => (
                        <ArticleDiff
                            key={text.key}
                            text={text}
                            view={view}
                            folded={changed.length > MANY}
                            contributors={contributors(text.key)}
                        />
                    ))}
                    {words.error && (
                        <p className="rounded-md border py-10 text-center text-sm text-removed">
                            {words.error}
                        </p>
                    )}
                    {!changed.length && !words.error && (
                        <p className="rounded-md border py-10 text-center text-sm text-muted-foreground">
                            {words.ready ? "Aucune différence" : "Chargement…"}
                        </p>
                    )}
                    {subject === "loi" && standalone.length > 0 && (
                        <details className="rounded-md border">
                            <summary className="list-none bg-muted px-4 py-2 text-sm font-medium">
                                Dispositions hors code
                            </summary>
                            <div className="space-y-2 border-t p-4 text-sm/6 whitespace-pre-line">
                                {standalone.map((s, i) => (
                                    <p key={i}>{typeset(s.text)}</p>
                                ))}
                            </div>
                        </details>
                    )}
                </div>
            </div>
        </div>
    );
};
