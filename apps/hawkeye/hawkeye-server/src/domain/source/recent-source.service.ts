import { PLAYER_REPOSITORY } from "@/domain/injection-tokens";
import { PlayerDirectory } from "@/domain/player/player-directory";
import type { PlayerRepository } from "@/domain/player/player.repository";
import {
    type CalendarEvent,
    parseChallengerCalendar,
} from "@/domain/tournament/challenger-calendar";
import type { Scoreboard } from "@/domain/tournament/scoreboard.adapter";
import { Inject, Injectable } from "@nestjs/common";
import {
    ARCHIVE_LAST_SEASON,
    atpPlayersFile,
    challengerCalendarFile,
    recentMatchFiles,
    scoreboardFiles,
} from "./source-file";
import { SourceReader } from "./source-reader.service";

export interface RecentSeason {
    matches: Record<string, string>[];
    scoreboards: Scoreboard[];
    challengers: CalendarEvent[];
    directory: PlayerDirectory;
}

/** What goes on after the archive, for a season. */
@Injectable()
export class RecentSource {
    constructor(
        private readonly reader: SourceReader,
        @Inject(PLAYER_REPOSITORY) private readonly players: PlayerRepository,
    ) {}

    /** Null when the archive has the whole season. */
    async read(season: number, today: string): Promise<RecentSeason | null> {
        if (season < ARCHIVE_LAST_SEASON) return null;
        const currentSeason = Number(today.slice(0, 4));
        const calendarFile = challengerCalendarFile(season, currentSeason);
        const [players, profiles, matches, scoreboards, calendar] =
            await Promise.all([
                this.players.findAll(),
                this.reader.read(atpPlayersFile),
                Promise.all(
                    recentMatchFiles(season, currentSeason).map((file) =>
                        this.reader.read(file),
                    ),
                ),
                Promise.all(
                    scoreboardFiles(season, today).map((file) =>
                        this.reader.readJson<Scoreboard>(file),
                    ),
                ),
                calendarFile && this.reader.readText(calendarFile),
            ]);
        const rows = matches.flat();
        return {
            matches: rows,
            scoreboards: scoreboards.filter((file) => file !== null),
            challengers: parseChallengerCalendar(calendar ?? "", season),
            directory: new PlayerDirectory(players, profiles, rows),
        };
    }
}
