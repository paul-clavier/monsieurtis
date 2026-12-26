import type { ImportReport } from "@/domain/import-run/import-run.repository";
import { PLAYER_REPOSITORY } from "@/domain/injection-tokens";
import type { PlayerRepository } from "@/domain/player/player.repository";
import { playersFile } from "@/domain/source/source-file";
import { SourceReader } from "@/domain/source/source-reader.service";
import { toInt } from "@/utils/csv";
import { parseCompactDate } from "@/utils/date";
import { Inject, Injectable } from "@nestjs/common";
import type { UseCase } from "../use-case";

@Injectable()
export class ImportPlayersUseCase implements UseCase<void, ImportReport> {
    constructor(
        private readonly reader: SourceReader,
        @Inject(PLAYER_REPOSITORY) private readonly players: PlayerRepository,
    ) {}

    async execute(): Promise<ImportReport> {
        const rows = await this.reader.read(playersFile);
        const players = rows.map((row) => ({
            id: Number(row.player_id),
            firstName: row.name_first!.trim(),
            lastName: row.name_last!.trim(),
            hand: /^[RLA]$/.test(row.hand!) ? row.hand! : null,
            bornOn: parseCompactDate(row.dob),
            country: /^[A-Z]{3}$/.test(row.ioc!) ? row.ioc! : null,
            heightCm: toInt(row.height),
        }));
        await this.players.saveMany(players);
        return {
            rowsRead: rows.length,
            rowsLoaded: players.length,
            issues: [],
        };
    }
}
