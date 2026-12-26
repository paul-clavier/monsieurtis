import { TOURNAMENT_CATALOG } from "@/domain/injection-tokens";
import {
    TournamentCatalog,
    type TournamentEditionRow,
    type TournamentNameRow,
} from "@/domain/tournament/tournament-catalog";
import { parseCsv } from "@/utils/csv";
import type { Provider } from "@nestjs/common";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

/** Next to `src` and `dist`. */
const DATA_FOLDER = join(process.cwd(), "data");

async function readData<Row>(name: string): Promise<Row[]> {
    const text = await readFile(join(DATA_FOLDER, name), "utf8");
    return parseCsv(text) as Row[];
}

export const TournamentCatalogProvider: Provider<TournamentCatalog> = {
    provide: TOURNAMENT_CATALOG,
    useFactory: async () =>
        new TournamentCatalog(
            await readData<TournamentNameRow>("tournament-names.csv"),
            await readData<TournamentEditionRow>("tournament-editions.csv"),
        ),
};
