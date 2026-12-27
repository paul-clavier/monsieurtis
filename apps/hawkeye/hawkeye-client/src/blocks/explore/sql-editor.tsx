import type { CompletionSource } from "@codemirror/autocomplete";
import {
    autocompletion,
    closeBrackets,
    closeBracketsKeymap,
    completionKeymap,
} from "@codemirror/autocomplete";
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { PostgreSQL, schemaCompletionSource } from "@codemirror/lang-sql";
import {
    bracketMatching,
    HighlightStyle,
    syntaxHighlighting,
} from "@codemirror/language";
import { EditorState, Prec } from "@codemirror/state";
import { EditorView, keymap, placeholder } from "@codemirror/view";
import { tags } from "@lezer/highlight";
import {
    AGENT_TABLES,
    columnsOfTable,
} from "@monsieurtis/hawkeye-interfaces/domain/agent-schema";
import type { Ref } from "react";
import { useEffect, useImperativeHandle, useRef } from "react";

type Table = keyof typeof AGENT_TABLES;

/** What it suggests while someone types. */
const SCHEMA = Object.fromEntries(
    (Object.keys(AGENT_TABLES) as Table[]).map((table) => [
        table,
        columnsOfTable(table),
    ]),
);

/** The words of a SELECT: Postgres has 800, most of them refused here. */
const WORDS =
    "SELECT FROM WHERE JOIN LEFT INNER ON USING AND OR NOT IN EXISTS BETWEEN LIKE ILIKE IS NULL TRUE FALSE AS DISTINCT GROUP ORDER BY HAVING LIMIT OFFSET ASC DESC NULLS FIRST LAST WITH UNION ALL CASE WHEN THEN ELSE END OVER PARTITION FILTER count sum avg min max round coalesce extract row_number rank lag lead"
        .split(" ")
        .map((label) => ({ label }));

const completeWord: CompletionSource = (context) => {
    // After a dot, only a column can follow.
    const word = context.matchBefore(/[\w.'"]*/);
    if (!word?.text || !/^[a-z]\w*$/i.test(word.text)) return null;
    return { from: word.from, options: WORDS, validFor: /^\w*$/ };
};

const COLOURS = HighlightStyle.define([
    { tag: tags.keyword, color: "var(--sql-keyword)", fontWeight: "500" },
    { tag: [tags.string, tags.special(tags.string)], color: "var(--sql-text)" },
    { tag: [tags.number, tags.bool, tags.null], color: "var(--sql-number)" },
    {
        tag: [tags.typeName, tags.standard(tags.name)],
        color: "var(--sql-type)",
    },
    {
        tag: tags.comment,
        color: "var(--muted-foreground)",
        fontStyle: "italic",
    },
]);

const THEME = EditorView.theme({
    "&": { fontSize: "13px", minHeight: "6.5rem", maxHeight: "40dvh" },
    "&.cm-focused": { outline: "none" },
    ".cm-scroller": {
        fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
        lineHeight: "1.6",
    },
    // The room below is for the button.
    ".cm-content": {
        padding: "0.625rem 0 2.75rem",
        caretColor: "var(--foreground)",
    },
    ".cm-line": { padding: "0 0.75rem" },
    ".cm-cursor": { borderLeftColor: "var(--foreground)" },
    ".cm-placeholder": { color: "var(--muted-foreground)" },
    "&.cm-focused .cm-matchingBracket": { backgroundColor: "var(--accent)" },
    ".cm-tooltip": {
        backgroundColor: "var(--popover)",
        color: "var(--popover-foreground)",
        border: "1px solid var(--border)",
        borderRadius: "6px",
        overflow: "hidden",
    },
    ".cm-tooltip.cm-tooltip-autocomplete > ul > li": { padding: "2px 8px" },
    ".cm-tooltip.cm-tooltip-autocomplete > ul > li[aria-selected]": {
        backgroundColor: "var(--accent)",
        color: "var(--accent-foreground)",
    },
});

export interface SqlEditorHandle {
    /** Puts another query in it. Undo brings the text before back. */
    setText: (text: string) => void;
}

interface SqlEditorProps {
    ref: Ref<SqlEditorHandle>;
    onChange: (text: string) => void;
    /** Ctrl or Cmd, and Enter. */
    onRun: () => void;
}

/** The text is the editor's own: it is told as it changes. */
export const SqlEditor = ({ ref, ...props }: SqlEditorProps) => {
    const parent = useRef<HTMLDivElement>(null);
    const editor = useRef<EditorView | null>(null);
    useImperativeHandle(ref, () => ({
        setText: (text) => {
            const view = editor.current;
            if (!view) return;
            view.dispatch({
                changes: { from: 0, to: view.state.doc.length, insert: text },
                selection: { anchor: text.length },
            });
            view.focus();
        },
    }));
    const latest = useRef(props);
    useEffect(() => {
        latest.current = props;
    });
    useEffect(() => {
        const view = new EditorView({
            parent: parent.current!,
            state: EditorState.create({
                extensions: [
                    Prec.highest(
                        keymap.of(
                            ["Ctrl-Enter", "Meta-Enter"].map((key) => ({
                                key,
                                run: () => {
                                    latest.current.onRun();
                                    return true;
                                },
                            })),
                        ),
                    ),
                    history(),
                    closeBrackets(),
                    bracketMatching(),
                    autocompletion({ icons: false }),
                    // Tab isn't taken: the keyboard can leave the editor.
                    keymap.of([
                        ...closeBracketsKeymap,
                        ...completionKeymap,
                        ...historyKeymap,
                        ...defaultKeymap,
                    ]),
                    PostgreSQL.language,
                    PostgreSQL.language.data.of({
                        autocomplete: schemaCompletionSource({
                            dialect: PostgreSQL,
                            schema: SCHEMA,
                        }),
                    }),
                    PostgreSQL.language.data.of({ autocomplete: completeWord }),
                    syntaxHighlighting(COLOURS),
                    THEME,
                    EditorView.lineWrapping,
                    EditorView.contentAttributes.of({
                        "aria-label": "SQL query",
                    }),
                    placeholder("SELECT …"),
                    EditorView.updateListener.of((update) => {
                        if (update.docChanged) {
                            latest.current.onChange(
                                update.state.doc.toString(),
                            );
                        }
                    }),
                ],
            }),
        });
        editor.current = view;
        return () => view.destroy();
    }, []);
    return <div ref={parent} />;
};
