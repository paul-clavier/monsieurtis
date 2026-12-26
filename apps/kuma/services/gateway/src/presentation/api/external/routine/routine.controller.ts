import { ReplaceRoutinesUseCase } from "@/domain/use-cases/mutate/replace-routines.use-case";
import {
    Body,
    Controller,
    HttpCode,
    HttpStatus,
    Param,
    Put,
} from "@nestjs/common";
import { ReplaceRoutinesDto } from "../../common/routine/routine.dto";

/** For Kuma's servers. The token says which one, and proves it. */
@Controller("routines")
export class RoutineController {
    constructor(private readonly replaceRoutines: ReplaceRoutinesUseCase) {}

    @Put("/:token")
    @HttpCode(HttpStatus.NO_CONTENT)
    async replace(
        @Param("token") token: string,
        @Body() { routines }: ReplaceRoutinesDto,
    ) {
        await this.replaceRoutines.execute({ token, routines });
    }
}
