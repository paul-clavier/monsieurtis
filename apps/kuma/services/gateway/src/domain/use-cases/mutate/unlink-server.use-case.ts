import { parseServerToken } from "@/domain/delivery/kuma-server.entity";
import { SERVER_REPOSITORY } from "@/domain/injection-tokens";
import { ServerNotConfirmedError } from "@/domain/routine/routine.error";
import type { ServerRepository } from "@/domain/server/server.repository";
import { Inject, Injectable } from "@nestjs/common";
import type { UseCase } from "../use-case";

export interface UnlinkServerPort {
    token: string;
    userId: string;
}

/** They signed out: its webhooks and routines stop. The server may be gone. */
@Injectable()
export class UnlinkServerUseCase implements UseCase<UnlinkServerPort, void> {
    constructor(
        @Inject(SERVER_REPOSITORY)
        private readonly servers: ServerRepository,
    ) {}

    async execute({ token, userId }: UnlinkServerPort): Promise<void> {
        const server = parseServerToken(token);
        if (!server) throw new ServerNotConfirmedError();
        await this.servers.unlink(server.name, userId);
    }
}
