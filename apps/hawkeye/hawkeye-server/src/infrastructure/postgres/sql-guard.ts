import { SqlRefusedError } from "@/domain/agent/agent.error";
import { AGENT_TABLES } from "@monsieurtis/hawkeye-interfaces/domain/agent-schema";
import { LONGEST_SQL } from "@monsieurtis/hawkeye-interfaces/dto/agent.dto";

/**
 * Reads SQL as Postgres does, with its own parser, and only lets through what is
 * on these lists: a kind of node, a field, a function that nobody thought of is
 * refused. The rights of the role are what protects the data. This also keeps
 * out what a role can't be denied: `set_config`, `pg_sleep`, the catalog, or
 * text made to fill the memory.
 */
const words = (text: string) => new Set(text.trim().split(/\s+/));

/** Not here: anything that writes, SET, generate_series, XML, JSON… */
const NODES = words(`
    SelectStmt CommonTableExpr ResTarget ColumnRef A_Star String Integer A_Const
    A_Expr BoolExpr NullTest BooleanTest FuncCall SortBy WindowDef JoinExpr
    RangeVar RangeSubselect List SubLink CaseExpr CaseWhen CoalesceExpr
    MinMaxExpr TypeCast GroupingSet GroupingFunc A_ArrayExpr RowExpr
    SQLValueFunction
`);

/** Not here: intoClause, lockingClause, schemaname, recursive, func_variadic… */
const FIELDS = words(`
    distinctClause targetList fromClause whereClause groupClause groupDistinct
    havingClause windowClause valuesLists sortClause limitOffset limitCount
    limitOption withClause op all larg rarg
    ctes ctename aliascolnames ctematerialized ctequery
    name val fields sval ival fval boolval isnull
    kind lexpr rexpr rexpr_list_start rexpr_list_end boolop args
    arg nulltesttype argisrow booltesttype
    funcname agg_order agg_filter over agg_within_group agg_star agg_distinct
    funcformat
    refname partitionClause orderClause frameOptions startOffset endOffset
    node sortby_dir sortby_nulls
    jointype isNatural usingClause quals alias rtindex aliasname colnames
    relname inh relpersistence
    lateral subquery items subLinkType testexpr operName subselect
    defresult expr result typeName names typmods typemod arrayBounds
    content elements list_start list_end row_format typmod location
`);

const FUNCTIONS = words(`
    count sum avg min max bool_and bool_or every stddev stddev_pop stddev_samp
    variance var_pop var_samp corr regr_slope regr_intercept
    percentile_cont percentile_disc mode
    row_number rank dense_rank percent_rank cume_dist ntile lag lead
    first_value last_value nth_value
    round floor ceil ceiling trunc abs sign sqrt power exp ln log mod div
    width_bucket
    lower upper initcap length char_length left right substring substr
    strpos position trim btrim ltrim rtrim split_part starts_with concat
    concat_ws reverse similar_to_escape like_escape
    extract date_part date_trunc age make_date to_char to_date now timezone
`);

const TYPES = words(`
    int2 int4 int8 numeric float4 float8 text varchar bpchar bool date time
    timestamp timestamptz interval
    tournament_category surface round match_ending point_outcome point_source
`);

const OPERATORS = words(`
    = <> != < > <= >= + - * / % ^ ||
    ~~ !~~ ~~* !~~* ~ !~ ~* !~*
    BETWEEN BETWEEN_SYMMETRIC
`);
// `BETWEEN` has its variants in several words.
const isOperator = (name: string) =>
    OPERATORS.has(name) || /^(NOT )?BETWEEN( SYMMETRIC)?$/.test(name);

/** `m.json_agg` calls `json_agg(m)`: a column that is a function in disguise. */
const FUNCTION_IN_DISGUISE =
    /^(pg_|lo_|json|xml|array_|string_|record|row_|to_json|query_|table_|cursor_|database_|schema_|set_|current_|dblink|txid)/i;

/** Each table can multiply the rows by those of another. */
const MOST_TABLES = 24;
/** Joined to itself, a text doubles each time: it would fill the memory. */
const MOST_JOINS_OF_TEXT = 24;

type Node = Record<string, unknown>;

export async function checkSql(text: string): Promise<string> {
    const sql = text.replace(/[;\s]+$/, "");
    if (sql.length > LONGEST_SQL) refuse("This query is too long");
    if (sql.includes("\0"))
        refuse("This query has a character that isn't text");

    const [statement, ...others] = await parseSql(sql);
    if (!statement) refuse("There is no query");
    if (others.length > 0) refuse("Send one query at a time");
    if (!isNode(statement.stmt) || !("SelectStmt" in statement.stmt)) {
        refuse("Only SELECT is allowed");
    }

    const checked = new Check();
    checked.visit(statement.stmt);
    checked.finish();
    return sql;
}

async function parseSql(sql: string): Promise<{ stmt?: unknown }[]> {
    // Loaded for the first query: most visits have none.
    const { parse } = await import("libpg-query");
    try {
        const { stmts = [] } = (await parse(sql)) as {
            stmts?: { stmt?: unknown }[];
        };
        return stmts;
    } catch (error) {
        return refuse(`This isn't valid SQL: ${(error as Error).message}`);
    }
}

class Check {
    private readonly tables: string[] = [];
    private readonly ctes = new Set<string>();
    private joinsOfText = 0;

    visit(value: unknown): void {
        if (Array.isArray(value)) {
            for (const item of value) this.visit(item);
            return;
        }
        if (!isNode(value)) return;
        for (const [key, child] of Object.entries(value)) {
            // A node is `{ Kind: { field: … } }`.
            if (/^[A-Z]/.test(key)) {
                if (!NODES.has(key)) refuse(`${key} isn't allowed`);
                this.checkNode(key, child as Node);
            } else if (!FIELDS.has(key)) {
                refuse(`${key} isn't allowed`);
            } else if (key === "typeName") {
                checkType(child as Node);
            }
            this.visit(child);
        }
    }

    finish(): void {
        if (this.tables.length > MOST_TABLES) refuse("Too many tables");
        if (this.joinsOfText > MOST_JOINS_OF_TEXT) refuse("Too many ||");
        for (const table of this.tables) {
            if (!Object.hasOwn(AGENT_TABLES, table) && !this.ctes.has(table)) {
                refuse(
                    `There is no table ${table}. There are: ${Object.keys(AGENT_TABLES).join(", ")}`,
                );
            }
        }
    }

    private checkNode(kind: string, node: Node): void {
        switch (kind) {
            case "RangeVar":
                this.tables.push(String(node["relname"]));
                return;
            case "CommonTableExpr": {
                const name = String(node["ctename"]);
                // Else a table of the catalog could be read by its side.
                if (name.startsWith("pg_")) refuse(`Rename ${name}`);
                this.ctes.add(name);
                return;
            }
            case "ColumnRef":
                for (const name of namesOf(node["fields"])) {
                    if (FUNCTION_IN_DISGUISE.test(name)) {
                        refuse(`${name} isn't allowed as a column`);
                    }
                }
                return;
            case "FuncCall": {
                const name = nameIn(node["funcname"]);
                if (!FUNCTIONS.has(name)) {
                    refuse(`The function ${name} isn't allowed`);
                }
                if (name.startsWith("concat")) {
                    this.joinsOfText += (node["args"] as unknown[]).length;
                }
                return;
            }
            case "A_Expr": {
                const [name = "", ...rest] = namesOf(node["name"]);
                if (rest.length > 0 || !isOperator(name)) {
                    refuse(`The operator ${name} isn't allowed`);
                }
                if (name === "||") this.joinsOfText++;
                return;
            }
            case "SubLink":
                for (const name of namesOf(node["operName"])) {
                    if (!isOperator(name)) {
                        refuse(`The operator ${name} isn't allowed`);
                    }
                }
                return;
            case "SQLValueFunction":
                if (node["op"] !== "SVFOP_CURRENT_DATE") {
                    refuse("Only current_date is allowed");
                }
        }
    }
}

function checkType(type: Node): void {
    const name = nameIn(type["names"]);
    if (!TYPES.has(name)) refuse(`The type ${name} isn't allowed`);
}

/** Without `pg_catalog`, that the parser adds, and no one else may. */
function nameIn(names: unknown): string {
    const [first = "", second, ...rest] = namesOf(names);
    if (second === undefined) return first;
    if (first !== "pg_catalog" || rest.length > 0) {
        refuse(`${[first, second, ...rest].join(".")} isn't allowed`);
    }
    return second;
}

const namesOf = (names: unknown): string[] =>
    ((names as { String?: { sval?: string } }[] | undefined) ?? []).flatMap(
        ({ String: text }) => (text ? [text.sval ?? ""] : []),
    );

const isNode = (value: unknown): value is Node =>
    typeof value === "object" && value !== null;

function refuse(reason: string): never {
    throw new SqlRefusedError(reason);
}
