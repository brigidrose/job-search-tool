-- ScoutReach phase 1: reorganize around companies, signals, contacts, and
-- outreach. Hand-written so existing data moves into the new tables before
-- the old columns are dropped. Table names are unqualified on purpose: the
-- same migration runs in the owner ("public") and "demo" schemas, possibly
-- on one reused connection, so temporary helpers are created idempotently
-- and removed at the end.

-- Company names are compared after normalizing (keep in sync with
-- normalizeCompanyName in lib/companies.ts).
CREATE OR REPLACE FUNCTION pg_temp.normalize_company(n TEXT) RETURNS TEXT AS $$
  SELECT COALESCE(
    NULLIF(
      regexp_replace(
        regexp_replace(
          regexp_replace(lower(n), '&', ' and ', 'g'),
          '\m(inc|incorporated|llc|corp|corporation|co|company|ltd|limited|pbc|plc|lp|holding|holdings)\M', ' ', 'g'),
        '[^a-z0-9]', '', 'g'),
      ''),
    regexp_replace(lower(n), '[^a-z0-9]', '', 'g'))
$$ LANGUAGE SQL IMMUTABLE;

-- Form D filings don't name the round; estimate it from the raise
-- (keep in sync with stagesForAmount in lib/formd/match.ts).
CREATE OR REPLACE FUNCTION pg_temp.stage_for_amount(amount DOUBLE PRECISION) RETURNS TEXT AS $$
  SELECT CASE
    WHEN amount IS NULL THEN NULL
    WHEN amount < 5000000 THEN 'Seed'
    WHEN amount < 20000000 THEN 'Series A'
    ELSE 'Series B+'
  END
$$ LANGUAGE SQL IMMUTABLE;

-- Enums ---------------------------------------------------------------------
CREATE TYPE "SignalType" AS ENUM ('formd', 'board_posting', 'funding', 'leadership');
CREATE TYPE "EmailStatus" AS ENUM ('verified', 'guessed', 'none');
CREATE TYPE "BoardProvider" AS ENUM ('greenhouse', 'lever', 'ashby', 'workable', 'smartrecruiters');
ALTER TYPE "OpportunityStatus" RENAME VALUE 'response_received' TO 'response';

-- New tables ----------------------------------------------------------------
CREATE TABLE "Company" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "normalizedName" TEXT NOT NULL,
    "domain" TEXT,
    "mailDomainOk" BOOLEAN,
    "stage" TEXT,
    "stageIsEstimate" BOOLEAN NOT NULL DEFAULT true,
    "city" TEXT,
    "state" TEXT,
    "remote" BOOLEAN NOT NULL DEFAULT false,
    "industry" TEXT,
    "firstSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "boardProvider" "BoardProvider",
    "boardSlug" TEXT,
    "boardConfirmed" BOOLEAN NOT NULL DEFAULT false,
    "boardCheckedAt" TIMESTAMP(3),
    "openRoles" INTEGER,
    "newsQuery" TEXT,
    "research" JSONB,
    "researchFetchedAt" TIMESTAMP(3),
    CONSTRAINT "Company_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Company_normalizedName_key" ON "Company"("normalizedName");

CREATE TABLE "Signal" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "type" "SignalType" NOT NULL,
    "title" TEXT NOT NULL,
    "sourceUrl" TEXT NOT NULL,
    "sourceDate" TIMESTAMP(3),
    "foundAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "firstViewedAt" TIMESTAMP(3),
    "details" JSONB,
    CONSTRAINT "Signal_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Signal_sourceUrl_key" ON "Signal"("sourceUrl");
CREATE INDEX "Signal_companyId_idx" ON "Signal"("companyId");
CREATE INDEX "Signal_foundAt_idx" ON "Signal"("foundAt");

CREATE TABLE "Contact" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "title" TEXT,
    "email" TEXT,
    "emailStatus" "EmailStatus" NOT NULL DEFAULT 'none',
    "reason" TEXT,
    "source" TEXT NOT NULL DEFAULT 'manual',
    "linkedinUrl" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Contact_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Contact_companyId_name_key" ON "Contact"("companyId", "name");

CREATE TABLE "OutreachRecord" (
    "id" TEXT NOT NULL,
    "opportunityId" TEXT NOT NULL,
    "contactId" TEXT,
    "templateId" TEXT,
    "channel" TEXT NOT NULL,
    "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "responseAt" TIMESTAMP(3),
    "nextFollowUpAt" TIMESTAMP(3),
    "note" TEXT,
    CONSTRAINT "OutreachRecord_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "OutreachRecord_opportunityId_idx" ON "OutreachRecord"("opportunityId");

CREATE TABLE "CollectorRun" (
    "id" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),
    "ok" BOOLEAN NOT NULL DEFAULT false,
    "items" INTEGER NOT NULL DEFAULT 0,
    "error" TEXT,
    CONSTRAINT "CollectorRun_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "CollectorRun_source_startedAt_idx" ON "CollectorRun"("source", "startedAt");

CREATE TABLE "AppState" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "lastTodayVisitAt" TIMESTAMP(3),
    CONSTRAINT "AppState_pkey" PRIMARY KEY ("id")
);

-- Templates: rename title -> name and switch to {{field}} tokens ---------------
ALTER TABLE "Template" ADD COLUMN "name" TEXT, ADD COLUMN "subject" TEXT;
UPDATE "Template" SET
  "name" = "title",
  "body" = replace(replace(replace(replace("body",
    '[Company]', '{{company}}'),
    '[Contact Name]', '{{contact}}'),
    '[Role]', '{{role}}'),
    '[Specific Detail]', '{{signal}}');
ALTER TABLE "Template" ALTER COLUMN "name" SET NOT NULL;
ALTER TABLE "Template" DROP COLUMN "title";

-- Companies from Form D filings -------------------------------------------------
INSERT INTO "Company" ("id", "name", "normalizedName", "domain", "mailDomainOk", "stage",
                       "city", "state", "remote", "industry", "firstSeenAt")
SELECT DISTINCT ON (pg_temp.normalize_company(l."companyName"))
  gen_random_uuid()::text, l."companyName", pg_temp.normalize_company(l."companyName"),
  l."guessedDomain",
  -- A domain was only kept when it had mail records.
  CASE WHEN l."guessedDomain" IS NOT NULL THEN true END,
  pg_temp.stage_for_amount(COALESCE(l."totalOfferingAmount", l."totalAmountSold")),
  l."city", l."state", l."remoteFriendly", l."industry", l."createdAt"
FROM "FormDLead" l
ORDER BY pg_temp.normalize_company(l."companyName"), l."dateFiled" DESC
ON CONFLICT ("normalizedName") DO NOTHING;

ALTER TABLE "FormDLead" ADD COLUMN "companyId" TEXT;
UPDATE "FormDLead" l SET "companyId" = c."id"
FROM "Company" c WHERE c."normalizedName" = pg_temp.normalize_company(l."companyName");

-- One "Recently funded" signal per filing.
INSERT INTO "Signal" ("id", "companyId", "type", "title", "sourceUrl", "sourceDate", "foundAt", "details")
SELECT gen_random_uuid()::text, l."companyId", 'formd',
  CASE WHEN COALESCE(l."totalOfferingAmount", l."totalAmountSold") IS NULL
    THEN 'Form D filed'
    ELSE 'Raising $' || to_char(COALESCE(l."totalOfferingAmount", l."totalAmountSold") / 1000000.0, 'FM999990.0') || 'M (Form D)'
  END,
  'https://www.sec.gov/Archives/edgar/data/' || (l."cik"::bigint)::text || '/' || replace(l."accessionNumber", '-', '') || '/',
  l."dateFiled", l."createdAt",
  jsonb_build_object(
    'totalOfferingAmount', l."totalOfferingAmount",
    'totalAmountSold', l."totalAmountSold",
    'dateOfFirstSale', l."dateOfFirstSale")
FROM "FormDLead" l WHERE l."companyId" IS NOT NULL
ON CONFLICT ("sourceUrl") DO NOTHING;

-- Executive officers named on the filing become likely contacts. Emails are
-- first-name guesses at a domain with mail records, and labeled as guesses.
INSERT INTO "Contact" ("id", "companyId", "name", "title", "email", "emailStatus", "reason", "source")
SELECT gen_random_uuid()::text, l."companyId", p->>'name',
  (SELECT string_agg(r, ', ') FROM jsonb_array_elements_text(p->'relationships') r),
  CASE WHEN l."guessedDomain" IS NOT NULL
    THEN lower(regexp_replace(split_part(p->>'name', ' ', 1), '[^A-Za-z]', '', 'g')) || '@' || l."guessedDomain" END,
  CASE WHEN l."guessedDomain" IS NOT NULL THEN 'guessed' ELSE 'none' END::"EmailStatus",
  'Executive officer named on the Form D filing', 'form_d'
FROM "FormDLead" l, jsonb_array_elements(l."principals") p
WHERE l."companyId" IS NOT NULL
  AND p->'relationships' ? 'Executive Officer'
  AND COALESCE(p->>'name', '') <> ''
ON CONFLICT ("companyId", "name") DO NOTHING;

-- Companies from tracked opportunities --------------------------------------
-- A second opportunity whose name normalizes the same as an earlier one gets
-- its own company, so no tracker row is merged away.
ALTER TABLE "Opportunity" ADD COLUMN "companyId" TEXT;

DROP TABLE IF EXISTS pg_temp.opp_company;
CREATE TEMP TABLE opp_company AS
SELECT o."id" AS opp_id, o."companyName", o."location", o."research", o."newsQuery",
       o."researchFetchedAt", o."createdAt",
       CASE WHEN row_number() OVER (PARTITION BY pg_temp.normalize_company(o."companyName") ORDER BY o."createdAt") = 1
         THEN pg_temp.normalize_company(o."companyName")
         ELSE pg_temp.normalize_company(o."companyName") || '-' || o."id"
       END AS norm
FROM "Opportunity" o;

INSERT INTO "Company" ("id", "name", "normalizedName", "city", "state", "remote", "firstSeenAt")
SELECT gen_random_uuid()::text, oc."companyName", oc.norm,
  -- "Charlotte, NC" -> city + state; anything else stays as the city text.
  CASE WHEN oc."location" ~ '^[^,]+,\s*[A-Z]{2}$' THEN trim(split_part(oc."location", ',', 1))
       WHEN oc."location" ~* '^\s*remote\s*$' THEN NULL
       ELSE oc."location" END,
  CASE WHEN oc."location" ~ '^[^,]+,\s*[A-Z]{2}$' THEN trim(split_part(oc."location", ',', 2)) END,
  COALESCE(oc."location" ~* '\mremote\M', false),
  oc."createdAt"
FROM opp_company oc
ON CONFLICT ("normalizedName") DO NOTHING;

UPDATE "Opportunity" o SET "companyId" = c."id"
FROM opp_company oc JOIN "Company" c ON c."normalizedName" = oc.norm
WHERE oc.opp_id = o."id";

-- Research now belongs to the company; keep the opportunity's when the
-- company has none.
UPDATE "Company" c SET
  "research" = oc."research",
  "newsQuery" = COALESCE(c."newsQuery", oc."newsQuery"),
  "researchFetchedAt" = oc."researchFetchedAt"
FROM opp_company oc
WHERE c."normalizedName" = oc.norm AND c."research" IS NULL AND oc."research" IS NOT NULL;

-- A remote location on the opportunity marks the company remote.
UPDATE "Company" c SET "remote" = true
FROM opp_company oc
WHERE c."normalizedName" = oc.norm AND oc."location" ~* '\mremote\M';

-- Contacts typed on opportunities become contacts (entered by the user).
INSERT INTO "Contact" ("id", "companyId", "name", "email", "emailStatus", "reason", "source")
SELECT gen_random_uuid()::text, o."companyId",
  COALESCE(NULLIF(o."contactName", ''), o."contactEmail"),
  NULLIF(o."contactEmail", ''),
  CASE WHEN NULLIF(o."contactEmail", '') IS NOT NULL THEN 'verified' ELSE 'none' END::"EmailStatus",
  'Added by you', 'manual'
FROM "Opportunity" o
WHERE COALESCE(NULLIF(o."contactName", ''), NULLIF(o."contactEmail", '')) IS NOT NULL
ON CONFLICT ("companyId", "name") DO UPDATE SET
  -- A typed email beats a pattern guess for the same person.
  "email" = EXCLUDED."email", "emailStatus" = EXCLUDED."emailStatus",
  "source" = 'manual', "reason" = 'Added by you'
WHERE EXCLUDED."email" IS NOT NULL;

-- Opportunity: new tracker columns, then drop the moved ones ------------------
ALTER TABLE "Opportunity"
  ADD COLUMN "savedAt" TIMESTAMP(3),
  ADD COLUMN "skippedReason" TEXT,
  ADD COLUMN "snoozedUntil" TIMESTAMP(3),
  ADD COLUMN "fitScore" DOUBLE PRECISION,
  ADD COLUMN "reasons" JSONB,
  ADD COLUMN "profileName" TEXT,
  ADD COLUMN "snapshot" JSONB,
  ALTER COLUMN "roleTitle" DROP NOT NULL;
-- Everything already in the tracker counts as saved. Scores and snapshots
-- are filled in by the app the first time each row is read.
UPDATE "Opportunity" SET "savedAt" = "createdAt";
ALTER TABLE "Opportunity" ALTER COLUMN "companyId" SET NOT NULL;
CREATE UNIQUE INDEX "Opportunity_companyId_key" ON "Opportunity"("companyId");

ALTER TABLE "Opportunity"
  DROP COLUMN "companyName",
  DROP COLUMN "contactName",
  DROP COLUMN "contactEmail",
  DROP COLUMN "location",
  DROP COLUMN "newsQuery",
  DROP COLUMN "research",
  DROP COLUMN "researchFetchedAt";

ALTER TABLE "FormDLead" DROP CONSTRAINT "FormDLead_opportunityId_fkey";
DROP INDEX "FormDLead_opportunityId_key";
ALTER TABLE "FormDLead"
  DROP COLUMN "opportunityId",
  DROP COLUMN "isSoutheast",
  DROP COLUMN "remoteFriendly";

-- Foreign keys ----------------------------------------------------------------
ALTER TABLE "Signal" ADD CONSTRAINT "Signal_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Opportunity" ADD CONSTRAINT "Opportunity_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Contact" ADD CONSTRAINT "Contact_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "OutreachRecord" ADD CONSTRAINT "OutreachRecord_opportunityId_fkey" FOREIGN KEY ("opportunityId") REFERENCES "Opportunity"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "OutreachRecord" ADD CONSTRAINT "OutreachRecord_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "Contact"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "OutreachRecord" ADD CONSTRAINT "OutreachRecord_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "Template"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "FormDLead" ADD CONSTRAINT "FormDLead_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE SET NULL ON UPDATE CASCADE;

DROP TABLE pg_temp.opp_company;
DROP FUNCTION pg_temp.normalize_company(TEXT);
DROP FUNCTION pg_temp.stage_for_amount(DOUBLE PRECISION);
