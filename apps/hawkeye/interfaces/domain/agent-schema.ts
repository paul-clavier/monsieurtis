/**
 * The tables that the agent may read, as it is told about them. A table that
 * isn't here is refused, whatever the agent writes.
 */
export const AGENT_TABLES = {
    tournament: `id, season_year, name ("Roland Garros", "Wimbledon", "Australian Open", "US Open", "Indian Wells"… the same every year), label, sponsor_name, city, category, surface, draw_size, starts_on (date). One row per edition.`,
    stage: `tournament_id, round, points. The ranking points for a player who stops at that round.`,
    entry: `tournament_id, player_id, seed, entry_type (Q, WC, LL, PR; null = direct), reached (round; 'W' for the champion), points (null = unknown). One row per player in a tournament. A title is reached = 'W'.`,
    player: `id, first_name, last_name, hand ('R', 'L', 'A' = both), born_on, country (3 letters, as 'FRA', 'ESP'), height_cm.`,
    match: `id, tournament_id, round, no, winner_id, loser_id, winner_rank, loser_rank, score ("6-4 7-6(5)", the winner's games first), ending, best_of, minutes, point_source (null = no points for this match), has_all_points.`,
    match_stats: `match_id, is_winner (whose statistics these are), aces, double_faults, serve_points, first_serves_in, first_serves_won, second_serves_won, service_games, break_points_saved, break_points_faced. Two rows per match, or none.`,
    match_set: `match_id, no, winner_games, loser_games, tie_break_loser_points. "winner" is the winner of the match, not of the set.`,
    game: `match_id, set_no, no, is_tie_break, served_by_winner, won_by_winner. Only for the few matches that have points.`,
    point: `match_id, no, set_no, game_no, served_by_winner, won_by_winner, outcome, serve_no (1 or 2), serve_kmh, rally_length. Only for a few thousand matches: say so.`,
    ranking_snapshot: `date (a Monday), player_id, rank, points. The official ATP ranking of each week.`,
    player_career: `player_id, wins, losses, titles, slam_titles, best_rank, weeks_at_no_1, first_season, last_season. Already counted, since 2000: faster than counting again.`,
    record_holder: `record_id, no, rank, player_id, value, opponent_id, tournament_id, detail, from_date, to_date, is_ongoing. The records of the Records page.`,
} as const satisfies Record<string, string>;

export const AGENT_ENUMS = {
    tournament_category:
        "GRAND_SLAM, MASTERS_1000, ATP_500, ATP_250, ATP_FINALS, NEXT_GEN_FINALS, TEAM_EVENT, DAVIS_CUP, OLYMPICS, CHALLENGER, ITF",
    surface: "HARD, CLAY, GRASS, CARPET",
    round: "Q1, Q2, Q3, Q4 (qualifying), R128, R64, R32, RR (round robin), R16, QF, SF, BR (bronze), F, W (champion). They compare in this order: reached >= 'SF'",
    match_ending:
        "COMPLETED, RETIRED, WALKOVER (not played: no win nor loss), DEFAULTED, ABANDONED, UNKNOWN",
    point_outcome:
        "ACE, UNRETURNED_SERVE, DOUBLE_FAULT, WINNER, FORCED_ERROR, UNFORCED_ERROR, UNKNOWN",
} as const;

/** Their columns, from the same text: what comes before the first sentence. */
export const columnsOfTable = (table: keyof typeof AGENT_TABLES): string[] => {
    let text: string = AGENT_TABLES[table];
    // The innermost brackets first, as they can hold others.
    for (let last = ""; last !== text; ) {
        last = text;
        text = text.replace(/\s*\([^()]*\)/g, "");
    }
    return text.split(".")[0]!.split(", ");
};
