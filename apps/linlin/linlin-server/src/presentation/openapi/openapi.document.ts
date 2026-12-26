import { OIDC_ISSUER_URL, PUBLIC_URL } from "@/app.constants";
import {
    PERMISSION_KEY,
    PERMISSIONS,
    type PermissionName,
} from "@/presentation/auth/permission.decorator";
import { REQUIRE_AUTH_KEY } from "@monsieurtis/ory-nest";
import type { INestApplication, Type } from "@nestjs/common";
import { MetadataScanner, ModulesContainer, Reflector } from "@nestjs/core";
import {
    DocumentBuilder,
    SwaggerModule,
    type OpenAPIObject,
} from "@nestjs/swagger";
import type { OperationObject } from "@nestjs/swagger/dist/interfaces/open-api-spec.interface";
import { buildSchemas, schemaRef } from "./openapi.schemas";
import type { OperationGroup } from "./operation.decorator";

const SECURITY = "MonsieurTis";

/** What a model reads before it uses the tools of the MCP gateway. */
const MCP_INSTRUCTIONS = `Linlin keeps cooking setups (recipes): a title, timings, ingredients from a shared catalog, and a write-up in blocks.
To save a recipe as a setup:
1. linlin_ingredients_match with every ingredient name, to find the catalog ids. Use a match as is; check candidates; linlin_ingredients_create for what is missing.
2. linlin_tags_list with scope "all", to reuse existing tags (new tag names are created).
3. linlin_setups_create. It is private unless isPublic. Its page is ${PUBLIC_URL}/setups/{id}.
4. linlin_photos_add_from_url, if the recipe has a photo online.`;

const GROUPS: Record<OperationGroup, string> = {
    setups: "Recipes, and the parts recipes are made of.",
    photos: "Photos of setups.",
    ingredients: "The ingredient catalog, shared by everyone.",
    tags: "The tags of setups and ingredients, shared by everyone.",
    "cook-ups":
        "Setups picked for a day of cooking, with what to buy and in which order to cook. Only you see yours.",
};

const errorResponse = (description: string) => ({
    description,
    content: { "application/json": { schema: schemaRef("Error") } },
});

type Handler = (...args: unknown[]) => unknown;

/** Methods of a controller, those it inherits included. */
const handlersOf = (controller: Type): Handler[] => {
    const prototype = controller.prototype as Record<string, unknown>;
    return new MetadataScanner()
        .getAllMethodNames(prototype)
        .map((name) => prototype[name] as Handler);
};

interface Access {
    permission: PermissionName;
    /** `false`: works signed out too. */
    signedIn: boolean;
}

/** Who can call each published route, by operation id. */
const readAccess = (app: INestApplication): Map<string, Access> => {
    const reflector = new Reflector();
    const controllers = [...app.get(ModulesContainer).values()]
        .flatMap((module) => [...module.controllers.values()])
        .map(({ metatype }) => metatype as Type);
    const access = new Map<string, Access>();
    for (const controller of controllers) {
        for (const handler of handlersOf(controller)) {
            const operation = Reflect.getMetadata(
                "swagger/apiOperation",
                handler,
            ) as { operationId?: string } | undefined;
            if (!operation?.operationId) continue;
            const read = <T>(key: string) =>
                reflector.getAllAndOverride<T | undefined>(key, [
                    handler,
                    controller,
                ]);
            const permission = read<PermissionName>(PERMISSION_KEY);
            if (!permission) {
                throw new Error(
                    `${operation.operationId}: no @Permission() on this route`,
                );
            }
            access.set(operation.operationId, {
                permission,
                signedIn: read<boolean>(REQUIRE_AUTH_KEY) ?? false,
            });
        }
    }
    return access;
};

/** The spec of the published routes: those marked `@Operation()`. */
export const createOpenApiDocument = (app: INestApplication): OpenAPIObject => {
    const document = SwaggerModule.createDocument(
        app,
        new DocumentBuilder()
            // 3.1 is the first version with plain JSON Schema, `null` included.
            .setOpenAPIVersion("3.1.0")
            .setTitle("Linlin")
            .setDescription(
                "Cooking setups: recipes with their ingredients, their write-up, and the setups they are made of.\n\nPublic setups, ingredients and tags can be read without signing in. The rest needs a MonsieurTis account.",
            )
            .setVersion("1.0.0")
            .addServer(PUBLIC_URL)
            .addOAuth2(
                {
                    type: "oauth2",
                    description: "Sign in with MonsieurTis.",
                    flows: {
                        authorizationCode: {
                            authorizationUrl: `${OIDC_ISSUER_URL}/oauth2/auth`,
                            tokenUrl: `${OIDC_ISSUER_URL}/oauth2/token`,
                            scopes: {
                                openid: "Know who you are",
                                offline_access: "Stay signed in",
                                ...PERMISSIONS,
                            },
                        },
                    },
                },
                SECURITY,
            )
            .build(),
        // Marks the routes that no `@Operation()` published.
        { operationIdFactory: () => "" },
    );
    const accessOf = readAccess(app);

    for (const [path, item] of Object.entries(document.paths)) {
        for (const [method, operation] of Object.entries(item) as [
            keyof typeof item,
            OperationObject,
        ][]) {
            const id = operation.operationId;
            if (!id) {
                delete item[method];
                continue;
            }
            const { permission, signedIn } = accessOf.get(id)!;
            const requirement = { [SECURITY]: [permission] };
            // `{}`: works signed out too, with public setups only.
            // The one with an account first: a client takes the first it can.
            operation.security = signedIn ? [requirement] : [requirement, {}];
            operation.responses["400"] = errorResponse(
                "The request isn't valid.",
            );
            operation.responses["401"] = errorResponse(
                signedIn
                    ? "You're not signed in, or your session has expired."
                    : "Your session has expired.",
            );
            const needs = `The sign-in needs \`${permission}\`${permission === "linlin:catalog" ? ", and only admins of Linlin can do this" : ""}.`;
            const documented = operation.responses["403"] as
                | { description: string }
                | undefined;
            operation.responses["403"] = errorResponse(
                [documented?.description, needs].filter(Boolean).join(" "),
            );
        }
        if (Object.keys(item).length === 0) delete document.paths[path];
    }

    document.tags = Object.entries(GROUPS).map(([name, description]) => ({
        name,
        description,
    }));
    Object.assign(document, { "x-mcp-instructions": MCP_INSTRUCTIONS });
    document.components = { ...document.components, schemas: buildSchemas() };
    return document;
};
