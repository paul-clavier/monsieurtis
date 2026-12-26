import { SOURCE_CLIENT } from "@/domain/injection-tokens";
import { Module } from "@nestjs/common";
import { HttpSourceClient } from "./http-source.client";

const providers = [{ provide: SOURCE_CLIENT, useClass: HttpSourceClient }];

@Module({ providers, exports: providers })
export class SourcesModule {}
