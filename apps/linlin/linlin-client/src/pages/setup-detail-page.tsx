import { setupQueryOptions } from "@/api/setups";
import { SetupMeta } from "@/blocks/components/setup-meta";
import { SetupPreview } from "@/blocks/components/setup-preview";
import { TagChips } from "@/blocks/components/tag-chips";
import { VisibilityBadge } from "@/blocks/components/visibility-badge";
import { PhotoGallery } from "@/blocks/photo-gallery";
import { VisibilityControl } from "@/blocks/visibility-control";
import { ingredientLabel, unitLabel, useI18n } from "@/i18n/i18n";
import { formatDuration, totalDuration } from "@/utils/format";
import type { Setup } from "@monsieurtis/linlin-interfaces/domain/setup.entity";
import { useAuth } from "@monsieurtis/ory-react";
import { Button } from "@monsieurtis/ui/components/button";
import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi, Link } from "@tanstack/react-router";
import { ArrowLeftIcon, PencilIcon } from "lucide-react";

const route = getRouteApi("/setups/$setupId");

const SetupLinks = ({ title, setups }: { title: string; setups: Setup[] }) =>
    setups.length === 0 ? null : (
        <section>
            <h2 className="form-section-title">{title}</h2>
            <ul className="setup-links">
                {setups.map((setup) => (
                    <li key={setup.id}>
                        <Link
                            to="/setups/$setupId"
                            params={{ setupId: setup.id }}
                        >
                            <span>{setup.label}</span>
                            <span className="leader" />
                            <span className="text-muted-foreground">
                                {formatDuration(totalDuration(setup))}
                            </span>
                        </Link>
                    </li>
                ))}
            </ul>
        </section>
    );

export const SetupDetailPage = () => {
    const { setupId } = route.useParams();
    const { data: setup } = useSuspenseQuery(setupQueryOptions(setupId));
    const { user } = useAuth();
    const isOwner = user?.sub === setup.ownerId;
    const isRoot = setup.parentSetups.length === 0;
    const { t, lang } = useI18n();

    return (
        <div className="flex flex-col gap-6">
            <Button variant="link" className="self-start px-0" asChild>
                <Link to="/">
                    <ArrowLeftIcon />
                    {t.common.backToIndex}
                </Link>
            </Button>
            <article className="surface sheet">
                <header className="flex flex-col items-center gap-4 text-center">
                    <div className="flex flex-wrap items-center justify-center gap-2">
                        {isRoot && (
                            <span className="root-tag">
                                {t.detail.rootSetup}
                            </span>
                        )}
                        {isOwner ? (
                            <VisibilityControl setup={setup} />
                        ) : (
                            <VisibilityBadge setup={setup} />
                        )}
                        {isOwner && (
                            <Button size="sm" variant="outline" asChild>
                                <Link
                                    to="/setups/$setupId/edit"
                                    params={{ setupId: setup.id }}
                                >
                                    <PencilIcon />
                                    {t.detail.edit}
                                </Link>
                            </Button>
                        )}
                    </div>
                    <h1 className="heading">{setup.label}</h1>
                    <p className="font-mono text-xs text-muted-foreground">
                        {setup.name}
                    </p>
                    <SetupMeta
                        setup={setup}
                        componentCount={setup.subSetups.length}
                        className="justify-center"
                    />
                    {setup.tags.length > 0 && (
                        <TagChips
                            tags={setup.tags}
                            variant="nested"
                            linked
                            className="mx-auto w-fit"
                        />
                    )}
                </header>

                <div className="mt-8 grid gap-10 md:grid-cols-[1fr_16rem]">
                    <div className="flex flex-col gap-8">
                        <section>
                            <h2 className="form-section-title">
                                {t.detail.method}
                            </h2>
                            <p className="prose-body">
                                {setup.description || t.detail.noMethod}
                            </p>
                        </section>
                        {setup.dressing && (
                            <section>
                                <h2 className="form-section-title">
                                    {t.detail.dressing}
                                </h2>
                                <p className="prose-body">{setup.dressing}</p>
                            </section>
                        )}
                        <PhotoGallery
                            setupId={setup.id}
                            label={setup.label}
                            photos={setup.photos}
                            isPrivate={!setup.isPublic}
                            editable={isOwner}
                        />
                    </div>
                    <aside className="flex flex-col gap-8">
                        {setup.ingredients.length > 0 && (
                            <section>
                                <h2 className="form-section-title">
                                    {t.detail.ingredients}
                                </h2>
                                <ul className="setup-links">
                                    {setup.ingredients.map((item) => (
                                        <li key={item.ingredientId}>
                                            <span>
                                                {ingredientLabel(
                                                    item.ingredient,
                                                    lang,
                                                )}
                                            </span>
                                            <span className="leader" />
                                            <span className="text-muted-foreground">
                                                {item.quantity}{" "}
                                                {unitLabel(item.unit, t)}
                                            </span>
                                        </li>
                                    ))}
                                </ul>
                            </section>
                        )}
                        <SetupLinks
                            title={t.detail.madeWith}
                            setups={setup.subSetups}
                        />
                    </aside>
                </div>
                {setup.parentSetups.length > 0 && (
                    <section className="mt-10">
                        <h2 className="form-section-title">
                            {t.detail.usedIn}
                        </h2>
                        <div className="setup-previews">
                            {setup.parentSetups.map((parent) => (
                                <SetupPreview key={parent.id} setup={parent} />
                            ))}
                        </div>
                    </section>
                )}
            </article>
        </div>
    );
};
