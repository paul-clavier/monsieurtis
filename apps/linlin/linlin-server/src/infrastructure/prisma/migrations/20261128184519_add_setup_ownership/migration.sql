-- Ownership + visibility for setups, ownership for saved views.
--
-- Existing rows predate auth: they become public and are owned by the
-- placeholder 'legacy'. On boot, the server reassigns 'legacy' rows to
-- LINLIN_LEGACY_OWNER_ID when that env var is set (ClaimLegacySetupsService).
-- Kratos identity IDs are UUIDs, so 'legacy' can never collide with a user.

-- AlterTable
ALTER TABLE "Setup" ADD COLUMN     "isPublic" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "ownerId" TEXT NOT NULL DEFAULT 'legacy';
ALTER TABLE "Setup" ALTER COLUMN "isPublic" SET DEFAULT false;
ALTER TABLE "Setup" ALTER COLUMN "ownerId" DROP DEFAULT;

-- AlterTable
ALTER TABLE "SetupView" ADD COLUMN     "ownerId" TEXT NOT NULL DEFAULT 'legacy';
ALTER TABLE "SetupView" ALTER COLUMN "ownerId" DROP DEFAULT;

-- CreateIndex
CREATE INDEX "Setup_ownerId_idx" ON "Setup"("ownerId");

-- CreateIndex
CREATE INDEX "Setup_isPublic_idx" ON "Setup"("isPublic");

-- CreateIndex
CREATE INDEX "SetupView_ownerId_idx" ON "SetupView"("ownerId");

-- ---------------------------------------------------------------------------
-- Invariant: every sub-setup of a public setup is public.
--
-- Checking direct edges is enough: if no public setup has a private child,
-- then by induction every descendant of a public setup is public.
--
-- The implicit Prisma join table "_SetupSubSetups" stores
--   "A" = the sub-setup (child), "B" = the setup it belongs to (parent).
--
-- The triggers are DEFERRABLE INITIALLY DEFERRED constraint triggers: they
-- run at COMMIT, so a transaction may publish a whole tree in any order (or
-- create a parent before its children) as long as the end state is valid.
-- The application checks the same rule first to return a friendly error;
-- these triggers are the backstop against bugs and races.
-- ---------------------------------------------------------------------------

-- A new or changed edge must not hang a private child under a public parent.
CREATE FUNCTION "linlin_check_sub_setup_edge"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM "Setup" parent, "Setup" child
        WHERE parent."id" = NEW."B"
          AND child."id" = NEW."A"
          AND parent."isPublic"
          AND NOT child."isPublic"
    ) THEN
        RAISE EXCEPTION 'public setup % cannot contain private sub-setup %', NEW."B", NEW."A"
            USING ERRCODE = 'check_violation',
                  CONSTRAINT = 'setup_public_children_public';
    END IF;
    RETURN NULL;
END;
$$;

CREATE CONSTRAINT TRIGGER "setup_sub_setup_edge_visibility"
    AFTER INSERT OR UPDATE ON "_SetupSubSetups"
    DEFERRABLE INITIALLY DEFERRED
    FOR EACH ROW EXECUTE FUNCTION "linlin_check_sub_setup_edge"();

-- A setup changing visibility must keep its edges valid in both directions:
--   now public  → all of its children must be public
--   now private → none of its parents may be public
-- Deferred triggers fire at COMMIT with the row as it was when queued, so the
-- current visibility is re-read rather than trusting NEW.
CREATE FUNCTION "linlin_check_setup_visibility"() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
    is_public BOOLEAN;
BEGIN
    SELECT "isPublic" INTO is_public FROM "Setup" WHERE "id" = NEW."id";
    IF NOT FOUND THEN
        RETURN NULL; -- deleted later in the same transaction
    END IF;

    IF is_public AND EXISTS (
        SELECT 1
        FROM "_SetupSubSetups" edge
        JOIN "Setup" child ON child."id" = edge."A"
        WHERE edge."B" = NEW."id" AND NOT child."isPublic"
    ) THEN
        RAISE EXCEPTION 'public setup % cannot contain private sub-setups', NEW."id"
            USING ERRCODE = 'check_violation',
                  CONSTRAINT = 'setup_public_children_public';
    END IF;

    IF NOT is_public AND EXISTS (
        SELECT 1
        FROM "_SetupSubSetups" edge
        JOIN "Setup" parent ON parent."id" = edge."B"
        WHERE edge."A" = NEW."id" AND parent."isPublic"
    ) THEN
        RAISE EXCEPTION 'setup % is used by a public setup and must stay public', NEW."id"
            USING ERRCODE = 'check_violation',
                  CONSTRAINT = 'setup_public_children_public';
    END IF;

    RETURN NULL;
END;
$$;

CREATE CONSTRAINT TRIGGER "setup_visibility_consistency"
    AFTER INSERT OR UPDATE OF "isPublic" ON "Setup"
    DEFERRABLE INITIALLY DEFERRED
    FOR EACH ROW EXECUTE FUNCTION "linlin_check_setup_visibility"();
