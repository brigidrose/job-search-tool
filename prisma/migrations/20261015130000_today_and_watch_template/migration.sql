ALTER TABLE "AppState" ADD COLUMN "todaySince" TIMESTAMP(3);

-- Template for "companies to watch": funded, but no open roles yet.
INSERT INTO "Template" ("id", "name", "category", "subject", "body")
SELECT gen_random_uuid()::text, 'Congratulate and ask about hiring', 'Network-first',
  'Congrats on the raise, {{company}}',
  E'Hi {{contact}},\n\nCongratulations on {{signal}}. It''s exciting to see {{company}} growing.\n\nI''m exploring my next role and would love to hear how you''re thinking about building out the team over the next few months. If it would help, I''m happy to share a bit about my background.\n\nBest,\nBrigid'
WHERE NOT EXISTS (SELECT 1 FROM "Template" WHERE "name" = 'Congratulate and ask about hiring');
