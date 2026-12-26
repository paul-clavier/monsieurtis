import { SiteLayout } from "@/layouts/site-layout";
import { createRootRoute } from "@tanstack/react-router";

export const Route = createRootRoute({ component: SiteLayout });
