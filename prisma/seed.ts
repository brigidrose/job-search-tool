import "dotenv/config";
import { ownerDb as prisma } from "../lib/db";
import { DEFAULT_TEMPLATES } from "../lib/default-templates";

async function main() {
  const count = await prisma.template.count();
  if (count > 0) {
    console.log(`Templates already seeded (${count}), skipping.`);
    return;
  }
  await prisma.template.createMany({ data: DEFAULT_TEMPLATES });
  console.log(`Seeded ${DEFAULT_TEMPLATES.length} templates.`);
}

main().finally(() => prisma.$disconnect());
