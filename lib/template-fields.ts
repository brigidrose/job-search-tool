import type { SignalItem } from "@/lib/types";

// Fills template field tokens. Client-safe so the editor and the company page
// preview the same text that gets sent.

export const TOKENS = ["company", "role", "contact", "signal"] as const;
export type Token = (typeof TOKENS)[number];
export type TemplateFields = Record<Token, string>;

export const TOKEN_HELP: Record<Token, string> = {
  company: "Company name",
  role: "Role you're pursuing",
  contact: "Contact's first name",
  signal: 'What surfaced the lead, e.g. "your recent $12M raise"',
};

function millions(amount: number) {
  const m = amount / 1_000_000;
  return `$${m >= 10 ? Math.round(m) : m.toFixed(1).replace(/\.0$/, "")}M`;
}

/** A phrase for the signal that triggered the lead, written to sit mid-sentence. */
export function signalPhrase(signal: SignalItem | null | undefined) {
  if (!signal) return "";
  switch (signal.type) {
    case "formd": {
      const amount = signal.details?.totalOfferingAmount ?? signal.details?.totalAmountSold;
      return amount ? `your recent ${millions(amount)} raise` : "your recent funding round";
    }
    case "board_posting":
      return `the ${signal.title} opening`;
    case "funding":
      return "your recent funding news";
    case "leadership":
      return "your recent leadership hire";
    case "hn_hiring":
      return `your ${signal.title} post on Hacker News`;
  }
}

const isRole = (s: SignalItem) => s.type === "board_posting" || s.type === "hn_hiring";

/** The signal worth mentioning: an open matching role first, then the newest news or funding. */
export function primarySignal(signals: SignalItem[]) {
  return (
    signals.find((s) => isRole(s) && s.matches && !s.closedAt) ??
    signals.find((s) => !isRole(s)) ??
    signals.find((s) => isRole(s) && !s.closedAt) ??
    null
  );
}

/** Replaces {{tokens}}; tokens with no value are left visible to fill by hand. */
export function fillTemplate(text: string, fields: Partial<TemplateFields>) {
  return text.replace(/\{\{\s*(\w+)\s*\}\}/g, (match, key: string) => {
    const value = fields[key as Token]?.trim();
    return value || match;
  });
}

export const firstName = (name: string | null | undefined) => name?.trim().split(/\s+/)[0] ?? "";
