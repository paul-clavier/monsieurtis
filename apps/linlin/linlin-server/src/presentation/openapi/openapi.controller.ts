import spec from "@monsieurtis/linlin-interfaces/openapi.json";
import { Controller, Get, Header } from "@nestjs/common";

/**
 * The spec of the version that runs. The MCP gateway makes its tools from it,
 * so they always match this API.
 */
@Controller("openapi.json")
export class OpenApiController {
    @Get()
    @Header("Cache-Control", "public, max-age=60")
    get() {
        return spec;
    }
}
