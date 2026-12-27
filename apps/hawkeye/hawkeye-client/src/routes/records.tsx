import { RecordsPage } from "@/pages/records-page";
import { RecordsSearch } from "@/utils/records";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/records")({
    validateSearch: RecordsSearch,
    component: RecordsPage,
});
