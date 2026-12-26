import { Controller, Get } from "@nestjs/common";

@Controller()
export class HealthController {
    /** Open to all: it says nothing. */
    @Get()
    check() {
        return { status: "ok" };
    }
}
