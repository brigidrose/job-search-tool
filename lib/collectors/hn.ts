import type { Prisma } from "@/app/generated/prisma/client";
import { upsertCompany, cleanDomain } from "@/lib/companies";
import type { Db } from "@/lib/db";
import type { SearchProfile } from "@/lib/search-profile";
import { functionOf, matchTitle } from "@/lib/titles";
import { findBoardLinks, findOtherLinks } from "./board-links";
import { getJson } from "./fetch";

// Hacker News "Ask HN: Who is hiring?" — a monthly thread where companies
// post their own openings, usually as "Company | Role | Location | Remote".
// Read through HN's public APIs (Firebase for the thread, Algolia for every
// comment in one request). Only posts with a role that fits the profile are
// kept, as hn_hiring signals keyed by the post's address.

type HnItem = { id: number; title?: string; time?: number };
type AlgoliaItem = {
  id: number;
  text: string | null;
  author: string | null;
  created_at: string;
  children: AlgoliaItem[];
};

/** The newest "Who is hiring?" thread, or null. */
async function latestThread() {
  const user = await getJson<{ submitted: number[] }>(
    "https://hacker-news.firebaseio.com/v0/user/whoishiring.json",
  );
  for (const id of user?.submitted.slice(0, 6) ?? []) {
    const item = await getJson<HnItem>(`https://hacker-news.firebaseio.com/v0/item/${id}.json`);
    if (item?.title && /^ask hn: who is hiring/i.test(item.title)) return item;
  }
  return null;
}

function decode(html: string) {
  return html
    .replace(/<a [^>]*href="([^"]+)"[^>]*>.*?<\/a>/gi, " $1 ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x2F;/g, "/")
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&gt;/g, ">")
    .replace(/&lt;/g, "<")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

export type HnPost = {
  id: number;
  company: string;
  headline: string;
  roles: string[];
  location: string | null;
  remote: boolean;
  links: string[];
  text: string;
  postedAt: Date;
};

const LOCATION_HINT = /\b(remote|onsite|on-site|hybrid|[A-Z][a-z]+,\s?[A-Z]{2}\b|NYC|SF|Bay Area|London|Berlin|Toronto)/;

/** Splits a post's first line into company, roles, and location. */
export function parsePost(item: AlgoliaItem): HnPost | null {
  if (!item.text) return null;
  const firstHtml = item.text.split(/<p>/i)[0];
  const headline = decode(firstHtml);
  const parts = headline.split(/\s+\|\s+|\s+\|\s*|\s*\|\s+/).map((p) => p.trim()).filter(Boolean);
  if (parts.length < 2) return null;

  const company = parts[0].replace(/\s*\(?https?:\/\/\S+\)?/g, "").replace(/\s*\(.*?\)\s*$/, "").trim();
  if (!company || company.length > 60) return null;

  const rest = parts.slice(1);
  const roles = rest
    .flatMap((p) => p.split(/\s*(?:,|;|\/| and | & )\s*/))
    .map((r) => r.replace(/^(hiring|roles?):?\s*/i, "").trim())
    .filter((r) => r.length > 3 && r.length < 80 && functionOf(r) && !LOCATION_HINT.test(r));
  const location = rest.find((p) => LOCATION_HINT.test(p)) ?? null;
  const text = decode(item.text);
  return {
    id: item.id,
    company,
    headline,
    roles: [...new Set(roles)],
    location,
    remote: /\bremote\b/i.test(headline),
    links: (item.text.match(/href="([^"]+)"/gi) ?? []).map((h) => h.slice(6, -1).replace(/&#x2F;/g, "/").replace(/&amp;/g, "&")),
    text,
    postedAt: new Date(item.created_at),
  };
}

/** Roles in the post that fit the profile, from the first line or the body. */
function fittingRoles(post: HnPost, profile: SearchProfile) {
  const fromLine = post.roles.filter((r) => matchTitle(r, profile).ok);
  if (fromLine.length) return fromLine;
  // "We're hiring a Senior Product Manager to…": look for profile titles in the body.
  const lower = post.text.toLowerCase();
  return profile.jobTitles.filter((t) => lower.includes(t.toLowerCase()) && matchTitle(t, profile).ok);
}

const SKIP_HOSTS = /(^|\.)(ycombinator\.com|linkedin\.com|github\.com|twitter\.com|x\.com|google\.com|notion\.site|wellfound\.com|angel\.co|forms\.gle|docs\.google\.com|calendly\.com)$/i;

export async function collectHn(db: Db, profile: SearchProfile) {
  const thread = await latestThread();
  if (!thread) return { posts: 0, kept: 0, threadId: null as number | null };
  const tree = await getJson<AlgoliaItem>(`https://hn.algolia.com/api/v1/items/${thread.id}`);
  const posts = (tree?.children ?? []).map(parsePost).filter((p): p is HnPost => !!p);

  let kept = 0;
  for (const post of posts) {
    const roles = fittingRoles(post, profile);
    if (!roles.length) continue;
    const sourceUrl = `https://news.ycombinator.com/item?id=${post.id}`;
    if (await db.signal.findUnique({ where: { sourceUrl }, select: { id: true } })) continue;

    const board = findBoardLinks(post.links.join(" "))[0] ?? null;
    const site = findOtherLinks(post.links.join(" "))
      .map((u) => cleanDomain(u))
      .find((d): d is string => !!d && !SKIP_HOSTS.test(d));
    const company = await upsertCompany(db, { name: post.company, domain: site ?? null });
    const fill: Prisma.CompanyUpdateInput = {};
    if (!company.discoveredVia) fill.discoveredVia = "hn";
    if (post.remote && !company.remote) fill.remote = true;
    // The company linked its own board, so it needs no guessing.
    if (board && !company.boardProvider) {
      fill.boardProvider = board.provider;
      fill.boardSlug = board.slug;
      fill.boardConfirmed = true;
    }
    if (Object.keys(fill).length) await db.company.update({ where: { id: company.id }, data: fill });

    await db.signal.create({
      data: {
        companyId: company.id,
        type: "hn_hiring",
        title: roles[0],
        sourceUrl,
        sourceDate: post.postedAt,
        details: {
          location: post.location,
          remote: post.remote,
          summary: post.headline.slice(0, 300),
          roles: roles.slice(0, 6),
        },
      },
    });
    kept++;
  }
  return { posts: posts.length, kept, threadId: thread.id };
}
