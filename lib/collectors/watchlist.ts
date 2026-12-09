import { cleanDomain, upsertCompany } from "@/lib/companies";
import type { Db } from "@/lib/db";
import type { SearchProfile } from "@/lib/search-profile";
import { parseBoardLink, findBoardLinks } from "./board-links";
import { boardCompanyName, checkCompanyBoard } from "./boards";
import { getHtml } from "./fetch";

// The user's own list: paste a careers page, a job board link, or just a
// company name. ScoutReach finds the board and reads it daily from then on.

export class WatchError extends Error {}

const nameFromDomain = (domain: string) =>
  domain.split(".")[0].replace(/[-_]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

export async function addToWatchlist(db: Db, input: string, profile: SearchProfile) {
  const raw = input.trim();
  if (!raw) throw new WatchError("Paste a careers page or type a company name");

  let company;
  if (/^https?:\/\//i.test(raw)) {
    const board = parseBoardLink(raw);
    if (board) {
      company = await upsertCompany(db, { name: await boardCompanyName(board.provider, board.slug) });
      await db.company.update({
        where: { id: company.id },
        data: { boardProvider: board.provider, boardSlug: board.slug, boardConfirmed: true, careersUrl: raw },
      });
    } else {
      // A careers page on the company's own site: look for the board it links to.
      const domain = cleanDomain(raw);
      if (!domain) throw new WatchError("That address doesn't look like a web page");
      const html = await getHtml(raw);
      const link = html ? findBoardLinks(html)[0] : undefined;
      const name = link ? await boardCompanyName(link.provider, link.slug) : nameFromDomain(domain);
      company = await upsertCompany(db, { name, domain });
      await db.company.update({
        where: { id: company.id },
        data: {
          careersUrl: raw,
          ...(link && !company.boardProvider
            ? { boardProvider: link.provider, boardSlug: link.slug, boardConfirmed: true }
            : {}),
        },
      });
    }
  } else {
    if (raw.length > 80) throw new WatchError("That's too long for a company name");
    company = await upsertCompany(db, { name: raw });
  }

  // Always marked as the user's own pick, even if a source found it first, so
  // the public demo never copies a company the user chose to watch.
  if (company.discoveredVia !== "watchlist") {
    await db.company.update({ where: { id: company.id }, data: { discoveredVia: "watchlist" } });
  }
  const check = await checkCompanyBoard(db, company.id, profile).catch(() => null);
  return { id: company.id, name: company.name, board: check };
}
