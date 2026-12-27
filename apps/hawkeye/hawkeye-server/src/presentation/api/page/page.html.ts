import {
    CATEGORY_LABELS,
    formatDate,
    formatPoints,
    formatRecord,
    formatRound,
    nameOf,
    surfaceLabel,
} from "@monsieurtis/hawkeye-interfaces/domain/format";
import {
    describeFinal,
    describeTournament,
    tournamentName,
} from "@monsieurtis/hawkeye-interfaces/domain/page-meta";
import type {
    PalmaresTournamentWithDraw,
    PalmaresTournamentWithFinal,
} from "@monsieurtis/hawkeye-interfaces/domain/palmares.entity";
import type { Ranking } from "@monsieurtis/hawkeye-interfaces/domain/ranking.entity";
import type { TennisRecordWithHolders } from "@monsieurtis/hawkeye-interfaces/domain/record.entity";
import { ROUNDS } from "@monsieurtis/hawkeye-interfaces/domain/tournament.entity";
import { Html, html } from "./html";

// The main content of each page, before its scripts run. The site then draws the
// page itself: this only has to say the same.

const PAGES = [
    ["/rankings", "Rankings"],
    ["/palmares", "Palmares"],
    ["/explore", "Explore"],
    ["/records", "Records"],
    ["/agent", "Agent"],
] as const;

export const withLayout = (content: Html): Html =>
    html`<div class="first-html">
        <header>
            <a href="/">Hawkeye</a>
            <nav>
                ${PAGES.map(
                    ([to, label]) => html`<a href="${to}">${label}</a>`,
                )}
            </nav>
        </header>
        <main>${content}</main>
    </div>`;

export const textHtml = (title: string, description: string): Html =>
    html`<h1>${title}</h1>
        <p>${description}</p>`;

export const rankingHtml = ({ live, rows }: Ranking): Html =>
    html`<h1>Rankings</h1>
        <p>
            ${`Live ATP ranking: the official one of ${live ? formatDate(live.officialDate) : ""}, with the results since.`}
        </p>
        <table>
            <tr>
                <th>Rank</th>
                <th>Player</th>
                <th>Points</th>
            </tr>
            ${rows.map(
                ({ rank, player, points }) =>
                    html`<tr>
                        <td>${rank}</td>
                        <td>${`${nameOf(player)} ${player.country ?? ""}`}</td>
                        <td>${formatPoints(points)}</td>
                    </tr>`,
            )}
        </table>`;

export const recordsHtml = (records: TennisRecordWithHolders[]): Html =>
    html`<h1>Records</h1>
        <p>
            Main draws of the ATP Tour, the Grand Slams and team events, since
            2000.
        </p>
        ${records.map(
            ({ title, holders, unit }) =>
                html`<h2>${title}</h2>
                    <ol>
                        ${holders.map(
                            ({ player, value }) =>
                                html`<li>
                                    ${`${nameOf(player)}: ${formatRecord(value, unit)}`}
                                </li>`,
                        )}
                    </ol>`,
        )}`;

const hrefOf = ({ season, slug }: PalmaresTournamentWithFinal) =>
    `/palmares/${season}/${slug}`;

export const seasonHtml = (
    season: number,
    seasons: number[],
    tournaments: PalmaresTournamentWithFinal[],
): Html =>
    html`<h1>${`Palmares ${season}`}</h1>
        <p>${`Every ATP tournament of ${season}, by date.`}</p>
        <table>
            <tr>
                <th>Date</th>
                <th>Tournament</th>
                <th>Level</th>
                <th>Surface</th>
                <th>Winner</th>
                <th>Points</th>
                <th>Finalist</th>
                <th>Score</th>
            </tr>
            ${tournaments.map(
                (tournament) =>
                    html`<tr>
                        <td>${formatDate(tournament.startsOn)}</td>
                        <td>
                            <a href="${hrefOf(tournament)}"
                                >${tournamentName(tournament)}</a
                            >
                        </td>
                        <td>${CATEGORY_LABELS[tournament.category]}</td>
                        <td>${surfaceLabel(tournament.surface)}</td>
                        <td>
                            ${tournament.final &&
                            nameOf(tournament.final.winner)}
                        </td>
                        <td>${tournament.final?.winner.points}</td>
                        <td>
                            ${tournament.final &&
                            nameOf(tournament.final.loser)}
                        </td>
                        <td>${tournament.final?.score}</td>
                    </tr>`,
            )}
        </table>
        <h2>Other seasons</h2>
        <p>
            ${seasons
                .filter((year) => year !== season)
                .map(
                    (year) =>
                        html`<a href="/palmares/${year}">${year}</a>${" "}`,
                )}
        </p>`;

export function tournamentHtml(tournament: PalmaresTournamentWithDraw): Html {
    const { season, final, stages, players, matches, editions } = tournament;
    const name = tournamentName(tournament);
    const nameById = new Map(
        players.map((player) => [player.id, nameOf(player)]),
    );
    const rounds = ROUNDS.filter(
        (round) =>
            !/^Q\d$/.test(round) &&
            matches.some((match) => match.round === round),
    ).toReversed();
    return html`<h1>${`${name} ${season}`}</h1>
        <p>${describeTournament(tournament)}</p>
        ${final && html`<p>${describeFinal(final)}</p>`}
        ${rounds.map((round) => {
            const points = stages.find(
                (stage) => stage.round === round,
            )?.points;
            return html`<h2>
                    ${`${formatRound(round)}${points ? `, ${formatPoints(points)} points` : ""}`}
                </h2>
                <ul>
                    ${matches
                        .filter((match) => match.round === round)
                        .map(
                            ({ winnerId, loserId, score }) =>
                                html`<li>
                                    ${`${nameById.get(winnerId)} beat ${nameById.get(loserId)} ${score ?? ""}`}
                                </li>`,
                        )}
                </ul>`;
        })}
        ${editions.length > 1 &&
        html`<h2>${`${name} by year`}</h2>
            <ul>
                ${editions.map(
                    (edition) =>
                        html`<li>
                            <a href="${hrefOf(edition)}">${edition.season}</a>
                            ${edition.final &&
                            `: ${nameOf(edition.final.winner)} beat ${nameOf(edition.final.loser)} ${edition.final.score ?? ""}`}
                        </li>`,
                )}
            </ul>`}
        <p>
            <a href="/palmares/${season}">${`All tournaments of ${season}`}</a>
        </p>`;
}
