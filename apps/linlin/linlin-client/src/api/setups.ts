import type { SetupPhoto } from "@monsieurtis/linlin-interfaces/domain/setup-photo.entity";
import type {
    SetupScope,
    SetupView,
    TagMatch,
} from "@monsieurtis/linlin-interfaces/domain/setup-view.entity";
import type {
    Setup,
    SetupRelations,
    SetupVisibility,
    SetupWithIngredientsAndBlocks,
} from "@monsieurtis/linlin-interfaces/domain/setup.entity";
import type {
    Tag,
    TagCatalog,
    TagGroup,
    TagScope,
    TagWithUsage,
} from "@monsieurtis/linlin-interfaces/domain/tag.entity";
import type { SetupViewCreateDTO } from "@monsieurtis/linlin-interfaces/dto/setup-view.dto";
import type {
    SetupCreateBodyInput,
    SetupHasPrivateDescendantsDetails,
    SetupUpdateInput,
} from "@monsieurtis/linlin-interfaces/dto/setup.dto";
import type {
    TagCreateInput,
    TagGroupUpdateInput,
    TagUpdateInput,
} from "@monsieurtis/linlin-interfaces/dto/tag.dto";
import type { QueryClient } from "@tanstack/react-query";
import { queryOptions } from "@tanstack/react-query";
import { ApiError, apiFetch, request, toQueryString } from "./http";

export type { SetupScope, TagMatch };

export interface SetupListParams {
    q?: string;
    tags?: string[];
    match?: TagMatch;
    scope?: SetupScope;
}

export type SetupWithTagsAndPhotosAndSubSetupsAndParentSetupsAndBlocks = Setup &
    Pick<
        SetupRelations,
        "tags" | "photos" | "subSetups" | "parentSetups" | "blocks"
    >;

const CARD_INCLUDE = "tags,photos,subSetups,parentSetups,blocks";
const DETAIL_INCLUDE = "tags,photos,subSetups,parentSetups,ingredients,blocks";

const ROOT_FILTER: Record<SetupScope, string | undefined> = {
    all: undefined,
    root: "true",
    nested: "false",
};

const normalize = (params: SetupListParams) => ({
    q: params.q?.trim() || undefined,
    tags: [...(params.tags ?? [])].sort(),
    match: params.match ?? "any",
    scope: params.scope ?? "all",
});

export const setupKeys = {
    all: ["setups"] as const,
    lists: () => [...setupKeys.all, "list"] as const,
    list: (params: SetupListParams) =>
        [...setupKeys.lists(), normalize(params)] as const,
    options: (visibility: SetupVisibility) =>
        [...setupKeys.all, "options", visibility] as const,
    detail: (id: string) => [...setupKeys.all, "detail", id] as const,
};

export const tagKeys = {
    all: ["tags"] as const,
    list: (scope: TagScope) => [...tagKeys.all, scope] as const,
    usage: () => [...tagKeys.all, "usage"] as const,
};

export const setupListQueryOptions = (params: SetupListParams) => {
    const { q, tags, match, scope } = normalize(params);
    const tagFilter = match === "all" ? "filters[tagsAll]" : "filters[tagsAny]";
    return queryOptions({
        queryKey: setupKeys.list(params),
        queryFn: () =>
            request<
                SetupWithTagsAndPhotosAndSubSetupsAndParentSetupsAndBlocks[]
            >(
                `/setups${toQueryString({
                    "filters[search]": q,
                    [tagFilter]: tags.length > 0 ? tags.join(",") : undefined,
                    "filters[root]": ROOT_FILTER[scope],
                    include: CARD_INCLUDE,
                    sort: "label:ASC",
                })}`,
            ),
    });
};

/** Candidates for "made with": public setups, or the viewer's private ones. */
export const setupOptionsQueryOptions = (visibility: SetupVisibility) =>
    queryOptions({
        queryKey: setupKeys.options(visibility),
        queryFn: () =>
            request<Setup[]>(
                `/setups${toQueryString({
                    "filters[visibility]": visibility,
                    sort: "label:ASC",
                })}`,
            ),
    });

export const setupQueryOptions = (id: string) =>
    queryOptions({
        queryKey: setupKeys.detail(id),
        queryFn: () =>
            request<Setup & SetupRelations>(
                `/setups/${id}${toQueryString({ include: DETAIL_INCLUDE })}`,
            ),
    });

/** Every readable sub-setup of `id`, at any depth, each once. */
export const setupDescendantsQueryOptions = (id: string) =>
    queryOptions({
        queryKey: [...setupKeys.detail(id), "descendants"] as const,
        queryFn: () =>
            request<SetupWithIngredientsAndBlocks[]>(
                `/setups/${id}/descendants`,
            ),
    });

/** What the setup catalog picker (Commis) reads before it renders. */
export const ensureCatalogPickerData = (queryClient: QueryClient) =>
    Promise.all([
        queryClient.ensureQueryData(setupListQueryOptions({})),
        queryClient.ensureQueryData(tagsQueryOptions()),
        // Cards nest the tags of a setup within the whole vocabulary.
        queryClient.ensureQueryData(tagsQueryOptions("all")),
        queryClient.ensureQueryData(viewsQueryOptions()),
    ]);

/** `used` (default): tags worth filtering by. `all`: every tag, to tag with. */
export const tagsQueryOptions = (scope: TagScope = "used") =>
    queryOptions({
        queryKey: tagKeys.list(scope),
        queryFn: () => request<TagCatalog>(`/tags${toQueryString({ scope })}`),
        staleTime: 5 * 60_000,
    });

export const createTag = (data: TagCreateInput) =>
    request<Tag>("/tags", { method: "POST", json: data });

/** Every tag with usage counts, and every group (signed-in only). */
export const tagUsageQueryOptions = () =>
    queryOptions({
        queryKey: tagKeys.usage(),
        queryFn: () => request<TagCatalog<TagWithUsage>>("/tags/usage"),
    });

export const updateTag = (name: string, data: TagUpdateInput) =>
    request<Tag>(`/tags/${encodeURIComponent(name)}`, {
        method: "PATCH",
        json: data,
    });

export const deleteTag = (name: string) =>
    request<{ name: string }>(`/tags/${encodeURIComponent(name)}`, {
        method: "DELETE",
    });

export const updateTagGroup = (id: string, data: TagGroupUpdateInput) =>
    request<TagGroup>(`/tag-groups/${encodeURIComponent(id)}`, {
        method: "PATCH",
        json: data,
    });

export const viewKeys = { all: ["setup-views"] as const };

export const viewsQueryOptions = () =>
    queryOptions({
        queryKey: viewKeys.all,
        queryFn: () =>
            request<SetupView[]>(
                `/setup-views${toQueryString({ sort: "name:ASC" })}`,
            ),
    });

export const createView = (data: SetupViewCreateDTO) =>
    request<{ id: string }>("/setup-views", { method: "POST", json: data });

export const deleteView = (id: string) =>
    request<{ id: string }>(`/setup-views/${id}`, { method: "DELETE" });

export const createSetup = (data: SetupCreateBodyInput) =>
    request<{ id: string }>("/setups", { method: "POST", json: data });

export const updateSetup = (id: string, data: SetupUpdateInput) =>
    request<{ id: string }>(`/setups/${id}`, { method: "PATCH", json: data });

/** 422 raised when a public setup would contain private sub-setups. */
export type PrivateDescendantsError = ApiError & {
    details: SetupHasPrivateDescendantsDetails;
};

export const isPrivateDescendantsError = (
    error: unknown,
): error is PrivateDescendantsError =>
    error instanceof ApiError && error.code === "SetupHasPrivateDescendants";

export const uploadSetupPhoto = (setupId: string, file: File) => {
    const body = new FormData();
    body.append("file", file);
    return request<SetupPhoto>(`/setups/${setupId}/photos`, {
        method: "POST",
        body,
    });
};

export const deleteSetup = (id: string) =>
    request<{ id: string }>(`/setups/${id}`, { method: "DELETE" });

export const deleteSetupPhoto = (photoId: string) =>
    request<{ id: string }>(`/photos/${photoId}`, { method: "DELETE" });

export const photoUrl = (photo: Pick<SetupPhoto, "id">) =>
    `/api/photos/${photo.id}/file`;

/** Photos of private setups need the access token, so `<img src>` won't do. */
export const photoBlobQueryOptions = (photo: Pick<SetupPhoto, "id">) =>
    queryOptions({
        queryKey: ["photo-blob", photo.id] as const,
        queryFn: async () => {
            const response = await apiFetch(`/photos/${photo.id}/file`);
            if (!response.ok) {
                throw new ApiError(response.status, response.statusText);
            }
            return response.blob();
        },
        staleTime: Infinity,
        gcTime: 5 * 60_000,
    });
