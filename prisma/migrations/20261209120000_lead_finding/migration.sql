-- Lead finding: discovery sources, closed roles, smarter title matching,
-- who-to-contact roles, and follow-ups set without a message.

-- AlterEnum
ALTER TYPE "SignalType" ADD VALUE 'hn_hiring';

-- AlterTable
ALTER TABLE "AppState" ADD COLUMN     "lastDiscoverAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Company" ADD COLUMN     "careersUrl" TEXT,
ADD COLUMN     "discoveredVia" TEXT;

-- AlterTable
ALTER TABLE "Opportunity" ADD COLUMN     "followUpAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "SearchProfile" ADD COLUMN     "contactRoles" JSONB NOT NULL DEFAULT '[]',
ADD COLUMN     "excludeWords" JSONB NOT NULL DEFAULT '[]',
ADD COLUMN     "seniority" JSONB NOT NULL DEFAULT '[]';

-- AlterTable
ALTER TABLE "Signal" ADD COLUMN     "closedAt" TIMESTAMP(3);


-- Every existing company came from a Form D filing or was added by hand.
UPDATE "Company" c SET "discoveredVia" = CASE
  WHEN EXISTS (SELECT 1 FROM "Signal" s WHERE s."companyId" = c."id" AND s."type" = 'formd') THEN 'formd'
  ELSE 'manual' END
WHERE "discoveredVia" IS NULL;

-- Template for the "I just applied" path.
INSERT INTO "Template" ("id", "name", "category", "subject", "body")
SELECT gen_random_uuid()::text, 'Note after applying', 'Follow-up',
  'Just applied: {{role}}',
  E'Hi {{contact}},\n\nI just applied for the {{role}} role at {{company}} and wanted to introduce myself directly. The work your team is doing lines up closely with what I''ve been focused on.\n\nIf it would help, I''m happy to share more about my background. Thanks for taking a look.\n\nBest,\nBrigid'
WHERE NOT EXISTS (SELECT 1 FROM "Template" WHERE "name" = 'Note after applying');
