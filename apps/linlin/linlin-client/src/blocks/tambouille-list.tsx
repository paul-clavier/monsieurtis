import { useI18n } from "@/i18n/i18n";
import { formatDay, today } from "@/utils/format";
import type { TambouilleWithSetups } from "@monsieurtis/linlin-interfaces/domain/tambouille.entity";
import { Link } from "@tanstack/react-router";

/** Cook-ups, as the server sorts them (latest date first). */
export const TambouilleList = ({
    tambouilles,
}: {
    tambouilles: TambouilleWithSetups[];
}) => {
    const { t, lang } = useI18n();
    const now = today();

    if (tambouilles.length === 0) {
        return <p className="eyebrow py-6 text-center">{t.commis.empty}</p>;
    }

    return (
        <ul className="tambouille-list">
            {tambouilles.map((tambouille) => (
                <li key={tambouille.id}>
                    <Link
                        to="/commis/$tambouilleId"
                        params={{ tambouilleId: tambouille.id }}
                        className="tambouille-row"
                        data-past={tambouille.date < now ? "" : undefined}
                    >
                        <span className="tambouille-row-date">
                            {tambouille.date === now
                                ? t.commis.today
                                : formatDay(tambouille.date, lang, "short")}
                        </span>
                        <span className="tambouille-row-body">
                            <span className="tambouille-row-name">
                                {tambouille.name}
                            </span>
                            <span className="tambouille-row-setups">
                                {tambouille.setups
                                    .map((setup) => setup.label)
                                    .join(" · ")}
                            </span>
                        </span>
                    </Link>
                </li>
            ))}
        </ul>
    );
};
