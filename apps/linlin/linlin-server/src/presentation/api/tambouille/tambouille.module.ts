import { TambouilleDomainModule } from "@/domain/tambouille/tambouille.module";
import { Module } from "@nestjs/common";
import { TambouilleController } from "./tambouille.controller";

@Module({
    imports: [TambouilleDomainModule],
    controllers: [TambouilleController],
})
export class TambouilleApiModule {}
