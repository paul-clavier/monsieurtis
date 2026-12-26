import type { SourceFile } from "@/domain/source/source-file";
import type { SourceClient } from "@/domain/source/source.client";
import { SourceUnavailableError } from "@/domain/source/source.error";
import { runPool } from "@/utils/pool";
import { Injectable } from "@nestjs/common";
import { setTimeout as wait } from "node:timers/promises";

const ADDRESSES: Record<SourceFile["source"], string> = {
    "sackmann-archive":
        "https://huggingface.co/datasets/Aneeshers/tennis-sackmann-archive/resolve/main",
    "match-charting":
        "https://raw.githubusercontent.com/JeffSackmann/tennis_MatchChartingProject/master",
    tennismylife: "https://stats.tennismylife.org/data",
    "espn-scores": "https://site.api.espn.com/apis/site/v2/sports/tennis/atp",
    "espn-rankings":
        "https://sports.core.api.espn.com/v2/sports/tennis/leagues/atp",
    wikipedia: "https://en.wikipedia.org/w",
};

/** Written anew for each call: pieces of two answers wouldn't fit together. */
const ANSWERED_WHOLE: SourceFile["source"][] = [
    "espn-scores",
    "espn-rankings",
    "wikipedia",
];

/**
 * Large files are read in pieces: a connection that drops then costs one piece,
 * not the whole file.
 */
const PIECE_BYTES = 512 * 1024;
const PIECES_AT_ONCE = 4;
const TIMEOUT_MS = 90_000;
const ATTEMPTS = 6;

interface Piece {
    bytes: Uint8Array;
    /** Size of the whole file. */
    total: number;
    /** Changes with the content of the file. */
    version: string | null;
}

@Injectable()
export class HttpSourceClient implements SourceClient {
    async fetch(file: SourceFile): Promise<string | null> {
        const first = await this.fetchPiece(file, 0);
        if (!first) return null;
        const starts: number[] = [];
        for (let at = first.bytes.length; at < first.total; at += PIECE_BYTES) {
            starts.push(at);
        }
        const content = new Uint8Array(first.total);
        content.set(first.bytes);
        let received = first.bytes.length;
        await runPool(starts, PIECES_AT_ONCE, async (start) => {
            const piece = await this.fetchPiece(file, start);
            if (
                !piece ||
                piece.version !== first.version ||
                piece.total !== first.total
            ) {
                throw new SourceUnavailableError(
                    file.key,
                    "changed while it was read",
                );
            }
            content.set(piece.bytes, start);
            received += piece.bytes.length;
        });
        if (received !== first.total) {
            const reason = `${received} bytes of ${first.total}`;
            throw new SourceUnavailableError(file.key, reason);
        }
        return new TextDecoder().decode(content);
    }

    /** Null when there is no such file. */
    private async fetchPiece(
        file: SourceFile,
        start: number,
    ): Promise<Piece | null> {
        const isWhole = ANSWERED_WHOLE.includes(file.source);
        const address = `${ADDRESSES[file.source]}/${file.path}`;
        let reason = "";
        for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
            if (attempt > 1) await wait(2 ** attempt * 500);
            try {
                const response = await fetch(address, {
                    headers: {
                        // ESPN wants clients to have a name.
                        "User-Agent": "tennis-data-import/1.0",
                        // Pieces of a compressed file couldn't be put together.
                        ...(!isWhole && {
                            Range: `bytes=${start}-${start + PIECE_BYTES - 1}`,
                            "Accept-Encoding": "identity",
                        }),
                    },
                    signal: AbortSignal.timeout(TIMEOUT_MS),
                });
                if (response.status === 404) return null;
                if (response.ok) {
                    const bytes = await response.bytes();
                    const range = response.headers.get("content-range");
                    return {
                        // No range: the source sent the whole file at once.
                        bytes: range
                            ? bytes
                            : bytes.subarray(
                                  start,
                                  start === 0 ? undefined : start + PIECE_BYTES,
                              ),
                        total: range
                            ? Number(range.split("/")[1])
                            : bytes.length,
                        version: response.headers.get("etag"),
                    };
                }
                reason = `HTTP ${response.status}`;
            } catch (error) {
                reason = String(error);
            }
        }
        throw new SourceUnavailableError(file.key, reason);
    }
}
