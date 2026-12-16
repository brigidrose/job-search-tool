"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { AppliedPreview } from "@/lib/applied";
import type { DiscoverResult } from "@/lib/collectors/discover";
import type { FeedbackItem, FeedbackKind } from "@/lib/feedback";
import type { CollectResult } from "@/lib/collectors/run";
import type { TodayActivity, TodayReminder, WeekSummary } from "@/lib/leads";
import type { SkipNudges } from "@/lib/scoring";
import type { SearchProfile, SearchProfileInput } from "@/lib/search-profile";
import type {
  Channel,
  CollectorStatus,
  CompanyDetail,
  CompanyResearch,
  ContactItem,
  LeadRow,
  NewCompany,
  OutreachItem,
  Status,
  Template,
  TrackerRow,
} from "@/lib/types";

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error ?? `Request failed (${res.status})`);
  return data as T;
}

// Query keys. Mutations invalidate whole groups: a triage action, for
// example, changes the feed, Today, the tracker, and the company page.
const LEADS_KEY = ["leads"];
const COMPANY_KEY = ["company"];
const TRACKER_KEY = ["tracker"];
const OUTREACH_KEY = ["outreach"];
const TEMPLATES_KEY = ["templates"];

function useInvalidate() {
  const queryClient = useQueryClient();
  return (...keys: string[][]) =>
    Promise.all(keys.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
}

const ALL_LEAD_DATA = [LEADS_KEY, COMPANY_KEY, TRACKER_KEY, OUTREACH_KEY];

// --- Leads -----------------------------------------------------------------

export type LeadsData = {
  leads: LeadRow[];
  profileName: string;
  nudges: SkipNudges;
  lastDiscoverAt: string | null;
};

export function useLeads() {
  return useQuery({
    queryKey: [...LEADS_KEY, "all"],
    queryFn: () => request<LeadsData>("/api/leads"),
  });
}

export type TodayData = {
  since: string;
  lastDiscoverAt: string | null;
  newLeads: LeadRow[];
  moreNewLeads: number;
  reminders: TodayReminder[];
  moreReminders: number;
  activity: TodayActivity[];
  moreActivity: number;
  week: WeekSummary;
};

export function useToday() {
  return useQuery({
    queryKey: [...LEADS_KEY, "today"],
    queryFn: () => request<TodayData>("/api/today"),
  });
}

export type DiscoverSummary = {
  discovery: DiscoverResult;
  boards: { companiesChecked: number; newSignals: number; errors: number; unfinished: number };
};

export function useDiscover() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: () => request<DiscoverSummary>("/api/discover", { method: "POST" }),
    onSettled: () => invalidate(...ALL_LEAD_DATA, ["collectors"]),
  });
}

export function useWatch() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (input: string) =>
      request<{ id: string; name: string; board: { openRoles: number; newSignals: number } | null }>(
        "/api/watchlist",
        { method: "POST", body: JSON.stringify({ input }) },
      ),
    onSuccess: () => invalidate(...ALL_LEAD_DATA),
  });
}

export type AppliedResult = {
  companyId: string;
  companyName: string;
  opportunityId: string;
  followUpDays: number;
  lookFor: { function: string | null; titles: string[] };
  contacts: { id: string; name: string; title: string | null; email: string | null; emailStatus: string }[];
};

export function usePreviewApplied() {
  return useMutation({
    mutationFn: (jobUrl: string) =>
      request<AppliedPreview>("/api/applied", { method: "POST", body: JSON.stringify({ jobUrl, preview: true }) }),
  });
}

export function useRecordApplied() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (input: AppliedPreview & { followUpDays?: number }) =>
      request<AppliedResult>("/api/applied", { method: "POST", body: JSON.stringify(input) }),
    onSuccess: () => invalidate(...ALL_LEAD_DATA),
  });
}

export type TriageInput =
  | { action: "save" }
  | { action: "skip"; reason?: string }
  | { action: "restore" };

export function useTriage() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({ companyId, ...input }: TriageInput & { companyId: string }) =>
      request<{ ok: true }>(`/api/companies/${companyId}/triage`, {
        method: "POST",
        body: JSON.stringify(input),
      }),
    onSuccess: () => invalidate(...ALL_LEAD_DATA),
  });
}

// --- Companies ---------------------------------------------------------------

export function useCompany(id: string) {
  return useQuery({
    queryKey: [...COMPANY_KEY, id],
    queryFn: () => request<CompanyDetail>(`/api/companies/${id}`),
    enabled: !!id,
  });
}

export function useAddCompany() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (input: NewCompany) =>
      request<{ id: string }>("/api/companies", { method: "POST", body: JSON.stringify(input) }),
    onSuccess: () => invalidate(...ALL_LEAD_DATA),
  });
}

export type CompanyPatch = {
  domain?: string | null;
  remote?: boolean;
  city?: string | null;
  state?: string | null;
  stage?: string | null;
  newsQuery?: string | null;
  boardProvider?: string | null;
  boardSlug?: string | null;
  boardConfirmed?: boolean;
};

export function useUpdateCompany(id: string) {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (patch: CompanyPatch) =>
      request<{ ok: true }>(`/api/companies/${id}`, { method: "PATCH", body: JSON.stringify(patch) }),
    onSuccess: () => invalidate(...ALL_LEAD_DATA),
  });
}

export function useCheckBoard(id: string) {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: () =>
      request<{ found: boolean; openRoles?: number; newSignals?: number }>(
        `/api/companies/${id}/board`,
        { method: "POST" },
      ),
    onSuccess: () => invalidate(...ALL_LEAD_DATA),
  });
}

export function useResearchCompany(id: string) {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: () =>
      request<{ research: CompanyResearch }>(`/api/companies/${id}/research`, { method: "POST" }),
    onSuccess: () => invalidate(COMPANY_KEY),
  });
}

// --- Contacts ----------------------------------------------------------------

export type ContactInput = {
  name?: string;
  title?: string | null;
  email?: string | null;
  linkedinUrl?: string | null;
};

export function useAddContact(companyId: string) {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (input: ContactInput) =>
      request<ContactItem>(`/api/companies/${companyId}/contacts`, {
        method: "POST",
        body: JSON.stringify(input),
      }),
    onSuccess: () => invalidate(COMPANY_KEY, LEADS_KEY),
  });
}

export function useUpdateContact() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({ id, ...input }: ContactInput & { id: string }) =>
      request<ContactItem>(`/api/contacts/${id}`, { method: "PATCH", body: JSON.stringify(input) }),
    onSuccess: () => invalidate(COMPANY_KEY),
  });
}

export function useDeleteContact() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (id: string) => request<{ ok: true }>(`/api/contacts/${id}`, { method: "DELETE" }),
    onSuccess: () => invalidate(COMPANY_KEY, LEADS_KEY),
  });
}

// --- Tracker and outreach ----------------------------------------------------

export function useTracker() {
  return useQuery({ queryKey: TRACKER_KEY, queryFn: () => request<TrackerRow[]>("/api/opportunities") });
}

export function useUpdateOpportunity() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({ id, ...patch }: { id: string; status?: Status; roleTitle?: string | null; jobUrl?: string | null; notes?: string | null; followUpDays?: number | null }) =>
      request<{ ok: true }>(`/api/opportunities/${id}`, { method: "PATCH", body: JSON.stringify(patch) }),
    onSuccess: () => invalidate(TRACKER_KEY, COMPANY_KEY, LEADS_KEY),
  });
}

export function useOutreach() {
  return useQuery({ queryKey: OUTREACH_KEY, queryFn: () => request<OutreachItem[]>("/api/outreach") });
}

export type LogOutreachInput = {
  companyId: string;
  contactId?: string | null;
  templateId?: string | null;
  channel: Channel;
  followUpDays?: number;
  note?: string;
};

export function useLogOutreach() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (input: LogOutreachInput) =>
      request<OutreachItem>("/api/outreach", { method: "POST", body: JSON.stringify(input) }),
    onSuccess: () => invalidate(...ALL_LEAD_DATA),
  });
}

export function useUpdateOutreach() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({ id, ...patch }: { id: string; responded?: boolean; nextFollowUpAt?: string | null; note?: string | null }) =>
      request<{ ok: true }>(`/api/outreach/${id}`, { method: "PATCH", body: JSON.stringify(patch) }),
    onSuccess: () => invalidate(OUTREACH_KEY, TRACKER_KEY, COMPANY_KEY, LEADS_KEY),
  });
}

export function useDeleteOutreach() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (id: string) => request<{ ok: true }>(`/api/outreach/${id}`, { method: "DELETE" }),
    onSuccess: () => invalidate(OUTREACH_KEY, TRACKER_KEY, COMPANY_KEY),
  });
}

// --- Templates -----------------------------------------------------------------

export function useTemplates() {
  return useQuery({ queryKey: TEMPLATES_KEY, queryFn: () => request<Template[]>("/api/templates") });
}

export type TemplateInput = { name: string; category: string; subject: string | null; body: string };

export function useSaveTemplate() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({ id, ...input }: TemplateInput & { id?: string }) =>
      request<Template>(id ? `/api/templates/${id}` : "/api/templates", {
        method: id ? "PATCH" : "POST",
        body: JSON.stringify(input),
      }),
    onSuccess: () => invalidate(TEMPLATES_KEY),
  });
}

export function useDeleteTemplate() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (id: string) => request<{ ok: true }>(`/api/templates/${id}`, { method: "DELETE" }),
    onSuccess: () => invalidate(TEMPLATES_KEY, OUTREACH_KEY),
  });
}

// --- Collectors ---------------------------------------------------------------

export function useCollectorStatus() {
  return useQuery({
    queryKey: ["collectors"],
    queryFn: () => request<CollectorStatus[]>("/api/collectors"),
  });
}

export function useRunCollectors() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: () =>
      request<CollectResult>("/api/collectors", { method: "POST" }),
    onSettled: () => invalidate(...ALL_LEAD_DATA, ["collectors"]),
  });
}

// --- Search profile -------------------------------------------------------------

const PROFILE_KEY = ["search-profile"];

export function useSearchProfile() {
  return useQuery({
    queryKey: PROFILE_KEY,
    queryFn: () => request<SearchProfile>("/api/search-profile"),
  });
}

export function useSaveSearchProfile() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: SearchProfileInput) =>
      request<SearchProfile>("/api/search-profile", {
        method: "POST",
        body: JSON.stringify(input),
      }),
    // The profile drives title matching and how unsaved leads score.
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: PROFILE_KEY });
      queryClient.invalidateQueries({ queryKey: LEADS_KEY });
      queryClient.invalidateQueries({ queryKey: COMPANY_KEY });
    },
  });
}

export type Session = {
  isOwner: boolean;
  signInAvailable: boolean;
  demoResetMinutes: number;
  feedbackAllowed: boolean;
};

const SESSION_KEY = ["session"];

export function useSession() {
  return useQuery({
    queryKey: SESSION_KEY,
    queryFn: () => request<Session>("/api/auth/session"),
  });
}

export function useSignIn() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (password: string) =>
      request<{ isOwner: boolean }>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ password }),
      }),
    // Signing in swaps demo data for real data, so drop everything cached.
    onSuccess: () => queryClient.resetQueries(),
  });
}

export function useSignOut() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => request<{ isOwner: boolean }>("/api/auth/logout", { method: "POST" }),
    onSuccess: () => queryClient.resetQueries(),
  });
}

export type FeedbackInput = {
  kind: FeedbackKind;
  note: string;
  page: string;
  screen: string | null;
};

const FEEDBACK_KEY = ["feedback"];

export function useFeedback(enabled = true) {
  return useQuery({
    queryKey: FEEDBACK_KEY,
    queryFn: () => request<FeedbackItem[]>("/api/feedback"),
    enabled,
  });
}

export function useSendFeedback() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: FeedbackInput) =>
      request<FeedbackItem>("/api/feedback", { method: "POST", body: JSON.stringify(input) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: FEEDBACK_KEY }),
  });
}

export function useMarkFeedback() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, done }: { id: string; done: boolean }) =>
      request<FeedbackItem>(`/api/feedback/${id}`, { method: "PATCH", body: JSON.stringify({ done }) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: FEEDBACK_KEY }),
  });
}

export function useDeleteFeedback() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => request<{ ok: true }>(`/api/feedback/${id}`, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: FEEDBACK_KEY }),
  });
}
