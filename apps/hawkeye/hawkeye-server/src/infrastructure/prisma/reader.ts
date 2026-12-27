/**
 * Gives the agent's role its rights, after each migration: it can read these
 * tables, and nothing else. Run in the image of the migrations, that only has
 * Bun: it imports nothing.
 */
import { SQL } from "bun";

/** Those of `AGENT_TABLES`: a test checks it. */
const TABLES =
    "tournament, stage, entry, player, match, match_stats, match_set, game, point, ranking_snapshot, player_career, record_holder";

const { DATABASE_URL, READER_DATABASE_URL } = process.env;
if (!DATABASE_URL || !READER_DATABASE_URL) {
    throw new Error("Set DATABASE_URL and READER_DATABASE_URL");
}
const { username: role, password } = new URL(READER_DATABASE_URL);
// They go in the SQL as they are: a role takes no parameters.
if (
    !/^[a-z][a-z0-9_]{1,40}$/.test(role) ||
    !/^[A-Za-z0-9]{8,100}$/.test(password)
) {
    throw new Error("The role or its password has a character it can't have");
}

const address = new URL(DATABASE_URL);
address.searchParams.delete("schema"); // Prisma's.
const database = address.pathname.slice(1);
if (!/^[A-Za-z0-9_-]+$/.test(database)) throw new Error("Odd database name");

const sql = new SQL(address.href, { max: 1 });
// All at once: the agent never sees the moment between two rights.
await sql.begin(async (tx) => {
    const [found] = await tx<
        unknown[]
    >`SELECT 1 FROM pg_roles WHERE rolname = ${role}`;
    if (!found) await tx.unsafe(`CREATE ROLE ${role}`);
    for (const statement of [
        `ALTER ROLE ${role} LOGIN CONNECTION LIMIT 6 PASSWORD '${password}'`,
        `ALTER ROLE ${role} SET default_transaction_read_only = on`,
        `ALTER ROLE ${role} SET statement_timeout = '10s'`,
        `ALTER ROLE ${role} SET idle_in_transaction_session_timeout = '20s'`,
        `ALTER ROLE ${role} SET search_path = public`,
        `REVOKE ALL ON ALL TABLES IN SCHEMA public FROM ${role}, PUBLIC`,
        `REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM ${role}, PUBLIC`,
        `REVOKE CREATE ON SCHEMA public FROM ${role}, PUBLIC`,
        // Even read-only, a role may fill temporary tables.
        `REVOKE TEMPORARY, CREATE ON DATABASE "${database}" FROM ${role}, PUBLIC`,
        `GRANT USAGE ON SCHEMA public TO ${role}`,
        `GRANT SELECT ON ${TABLES} TO ${role}`,
    ]) {
        await tx.unsafe(statement);
    }
    const [rights] = await tx<{ isTooStrong: boolean }[]>`
        SELECT rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication
            OR rolbypassrls OR EXISTS (
                SELECT 1 FROM pg_auth_members WHERE member = pg_roles.oid
            ) AS "isTooStrong"
        FROM pg_roles WHERE rolname = ${role}`;
    if (!rights || rights.isTooStrong)
        throw new Error(`${role} has rights it can't have`);
});
await sql.close();
console.log(`${role} can read: ${TABLES}`);
