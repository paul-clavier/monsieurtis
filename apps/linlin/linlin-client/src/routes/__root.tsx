import { SiteLayout } from "@/layouts/site-layout";
import type { OidcClient } from "@monsieurtis/ory-react";
import type { QueryClient } from "@tanstack/react-query";
import { createRootRouteWithContext } from "@tanstack/react-router";

export interface RouterContext {
    queryClient: QueryClient;
    auth: OidcClient;
}

export const Route = createRootRouteWithContext<RouterContext>()({
    component: SiteLayout,
});
