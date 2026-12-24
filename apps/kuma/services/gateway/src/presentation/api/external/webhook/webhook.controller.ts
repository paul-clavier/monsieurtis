import { DeliverWebhookUseCase } from "@/domain/use-cases/mutate/deliver-webhook.use-case";
import {
    Body,
    Controller,
    Headers,
    HttpCode,
    HttpStatus,
    Param,
    Post,
} from "@nestjs/common";

/** Open to anyone who has the address: the token in it is the key. */
@Controller("webhooks")
export class WebhookController {
    constructor(private readonly deliverWebhook: DeliverWebhookUseCase) {}

    @Post("/:token")
    @HttpCode(HttpStatus.ACCEPTED)
    async deliver(
        @Param("token") token: string,
        @Headers("content-type") contentType: string | undefined,
        @Body() body: unknown,
    ) {
        const { status } = await this.deliverWebhook.execute({
            token,
            contentType,
            // Without a body, the parser leaves an object.
            body: Buffer.isBuffer(body) ? body : Buffer.alloc(0),
        });
        return { status: status === null ? "pending" : "started" };
    }
}
