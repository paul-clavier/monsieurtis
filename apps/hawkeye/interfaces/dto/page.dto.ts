/**
 * Answer of `GET /pages`: what the edge writes in the HTML of a page, for those
 * who read it before any script runs, as search engines do.
 */
export interface SitePage {
    /** 404 when nothing is at this address. */
    status: 200 | 404;
    title: string;
    description: string;
    /** The one address of this content. */
    url: string;
    isIndexed: boolean;
    /** Schema.org data, as JSON that is safe in a `<script>`. */
    jsonLd: string | null;
    /** HTML. */
    content: string;
}
