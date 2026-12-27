import { describe, expect, it } from "vitest";
import { html, toScriptJson } from "./html";

describe("html", () => {
    it("escapes all that it is given, but its own HTML", () => {
        const name = `<script>"O'Neill" & co`;
        expect(html`<a title="${name}">${name}</a>`.text).toBe(
            '<a title="&lt;script&gt;&quot;O&#39;Neill&quot; &amp; co">&lt;script&gt;&quot;O&#39;Neill&quot; &amp; co</a>',
        );
        expect(
            html`<ul>
                ${[1, null, 2].map((no) => no && html`<li>${no}</li>`)}
            </ul>`.text,
        ).toBe("<ul> <li>1</li><li>2</li> </ul>");
    });

    it("never lets data close its script", () => {
        const text = toScriptJson({ name: "</script><b>" });
        expect(text).not.toContain("<");
        expect(JSON.parse(text)).toEqual({ name: "</script><b>" });
    });
});
