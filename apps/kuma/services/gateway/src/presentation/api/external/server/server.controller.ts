import { LinkServerUseCase } from "@/domain/use-cases/mutate/link-server.use-case";
import { UnlinkServerUseCase } from "@/domain/use-cases/mutate/unlink-server.use-case";
import { UserGuard, UserId } from "@/presentation/auth/user.guard";
import {
    Controller,
    Delete,
    HttpCode,
    HttpStatus,
    Param,
    Put,
    UseGuards,
} from "@nestjs/common";

/** For the app of someone who signed in. The token says which server. */
@Controller("servers")
@UseGuards(UserGuard)
export class ServerController {
    constructor(
        private readonly linkServer: LinkServerUseCase,
        private readonly unlinkServer: UnlinkServerUseCase,
    ) {}

    @Put("/:token")
    @HttpCode(HttpStatus.NO_CONTENT)
    async link(@Param("token") token: string, @UserId() userId: string) {
        await this.linkServer.execute({ token, userId });
    }

    @Delete("/:token")
    @HttpCode(HttpStatus.NO_CONTENT)
    async unlink(@Param("token") token: string, @UserId() userId: string) {
        await this.unlinkServer.execute({ token, userId });
    }
}
