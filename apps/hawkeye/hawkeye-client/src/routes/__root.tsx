import { SiteLayout } from "@/layouts/site-layout";
import { NotFoundPage } from "@/pages/not-found-page";
import { createRootRoute } from "@tanstack/react-router";

export const Route = createRootRoute({
    component: SiteLayout,
    notFoundComponent: NotFoundPage,
});
