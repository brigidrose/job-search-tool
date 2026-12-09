import { XMLParser } from "fast-xml-parser";
import type { Db } from "@/lib/db";
import { upsertCompany } from "@/lib/companies";
import type { SearchProfile } from "@/lib/search-profile";
import { contactRolesFor, leadershipRelevant, profileFunctions } from "@/lib/titles";
import { politeFetch } from "./fetch";

// Funding and leadership news from Google News RSS (no key, no search API).
// Headlines name the company: "Acme raises $20M Series A" or "Acme names
// Jane Doe VP of Product". Each becomes a funding or leadership signal keyed
// by the article's address. Leadership news counts only when the new leader
// is in a function the profile works in (or is a CEO or founder).

const rss = new XMLParser({ ignoreAttributes: true, isArray: (name) => name === "item" });

type Headline = { title: string; url: string; source: string | null; date: Date | null };

async function feed(query: string): Promise<Headline[]> {
  const res = await politeFetch(
    `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=en-US&gl=US&ceid=US:en`,
  );
  if (!res.ok) throw new Error(`Google News HTTP ${res.status}`);
  const items: { title?: unknown; link?: unknown; pubDate?: unknown; source?: unknown }[] =
    rss.parse(await res.text())?.rss?.channel?.item ?? [];
  return items.map((item) => {
    const source = typeof item.source === "string" ? item.source : null;
    let title = String(item.title ?? "");
    if (source && title.endsWith(` - ${source}`)) title = title.slice(0, -source.length - 3);
    const date = item.pubDate ? new Date(String(item.pubDate)) : null;
    return { title, url: String(item.link ?? ""), source, date: date && !Number.isNaN(date.getTime()) ? date : null };
  });
}

// Words headlines put before a name: "AI startup Acme raises…",
// "Boston-based Acme names…". Stripped from the front of a matched name.
const DESCRIPTORS = new Set([
  "the", "a", "an", "ai", "fintech", "healthtech", "insurtech", "proptech", "edtech", "climate", "climate-tech",
  "biotech", "saas", "b2b", "startup", "start-up", "company", "platform", "firm", "maker", "developer",
  "provider", "unicorn", "stealth", "exclusive", "report",
]);
const isDescriptor = (word: string) =>
  DESCRIPTORS.has(word.toLowerCase()) || /-(based|backed|founded)$/i.test(word) || /['’]s$/.test(word);

// Headlines may be in title case ("Acme Raises $5M"), so verbs match either way.
const either = (words: string[]) => words.map((w) => `[${w[0]}${w[0].toUpperCase()}]${w.slice(1)}`).join("|");

const NAME = "([A-Z][\\w.&'’-]*(?:\\s+(?:[A-Z][\\w.&'’-]*|AI|of|and|&)){0,3})";
const AMOUNT = "\\$\\s?[\\d.]+\\s*(?:[mM]{1,2}\\b|[mM]illion|[bB]n?\\b|[bB]illion)";
const FUNDING = new RegExp(
  `${NAME}\\s+(?:${either(["raises", "raised", "secures", "secured", "closes", "closed", "lands", "nabs", "bags", "announces"])})\\s+[^$]{0,30}${AMOUNT}`,
);
const ROUND = /\b(pre-seed|seed|series\s+[a-f])\b/i;
const LEADER_BEFORE = new RegExp(
  `${NAME}\\s+(?:${either(["appoints", "names", "hires", "taps", "welcomes", "promotes"])})\\s+`,
);
const LEADER_AFTER = new RegExp(`\\b(?:${either(["joins"])})\\s+${NAME}\\s+(?:as|As)\\s+`);

function cleanName(raw: string) {
  const words = raw.replace(/['’]s$/, "").trim().split(/\s+/);
  while (words.length > 1 && isDescriptor(words[0])) words.shift();
  const name = words.join(" ");
  // Too generic to be a company name on its own.
  if (!name || name.length < 2 || isDescriptor(name) || /^(This|Report|Exclusive)$/i.test(name)) return null;
  return name;
}

export function fundingCompany(title: string) {
  if (!ROUND.test(title) && !/\bseed\b/i.test(title)) return null;
  const m = title.match(FUNDING);
  return m ? cleanName(m[1]) : null;
}

export function leadershipCompany(title: string) {
  const m = title.match(LEADER_BEFORE) ?? title.match(LEADER_AFTER);
  return m ? cleanName(m[1]) : null;
}

/** The leadership titles worth watching, from the profile's contact roles. */
function leaderQuery(profile: SearchProfile) {
  const functions = profileFunctions(profile);
  const titles = contactRolesFor(profile)
    .filter((r) => functions.includes(r.function))
    .flatMap((r) => r.titles)
    .filter((t) => !/^(CEO|COO|CTO|CPO|CMO|CRO)$/.test(t))
    .slice(0, 6);
  if (!titles.length) return null;
  return `(${titles.map((t) => `"${t}"`).join(" OR ")}) (appoints OR names OR hires OR joins) startup when:14d`;
}

const FUNDING_QUERY =
  '(raises OR secures OR closes) ("Series A" OR "Series B" OR "seed round" OR "Series C") startup when:7d';

export async function collectNews(db: Db, profile: SearchProfile) {
  let funding = 0;
  let leadership = 0;
  const errors: string[] = [];

  const save = async (h: Headline, type: "funding" | "leadership", name: string) => {
    if (!h.url || (await db.signal.findUnique({ where: { sourceUrl: h.url }, select: { id: true } }))) {
      return false;
    }
    const company = await upsertCompany(db, { name });
    if (!company.discoveredVia) {
      await db.company.update({ where: { id: company.id }, data: { discoveredVia: "news" } });
    }
    await db.signal.create({
      data: {
        companyId: company.id,
        type,
        title: h.title.slice(0, 200),
        sourceUrl: h.url,
        sourceDate: h.date,
        details: { source: h.source },
      },
    });
    return true;
  };

  try {
    for (const h of await feed(FUNDING_QUERY)) {
      const name = fundingCompany(h.title);
      if (name && (await save(h, "funding", name))) funding++;
    }
  } catch (err) {
    errors.push(`Funding news: ${err instanceof Error ? err.message : err}`);
  }

  const query = leaderQuery(profile);
  if (query) {
    try {
      for (const h of await feed(query)) {
        if (!leadershipRelevant(h.title, profile)) continue;
        const name = leadershipCompany(h.title);
        if (name && (await save(h, "leadership", name))) leadership++;
      }
    } catch (err) {
      errors.push(`Leadership news: ${err instanceof Error ? err.message : err}`);
    }
  }
  return { funding, leadership, errors };
}
