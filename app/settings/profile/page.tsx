"use client";

import { useState } from "react";
import { toast } from "sonner";
import { ChipMultiSelect } from "@/components/chip-multi-select";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useSaveSearchProfile, useSearchProfile } from "@/lib/api";
import {
  EXCLUDE_WORD_OPTIONS,
  GEOGRAPHY_OPTIONS,
  INDUSTRY_OPTIONS,
  JOB_TITLE_OPTIONS,
  STAGE_OPTIONS,
  type SearchProfile,
  type SearchProfileInput,
} from "@/lib/search-profile";
import {
  contactRolesFor,
  DEFAULT_CONTACT_ROLES,
  FUNCTION_OPTIONS,
  profileFunctions,
  SENIORITY_HELP,
  SENIORITY_LEVELS,
  type ContactRole,
} from "@/lib/titles";

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">{children}</CardContent>
    </Card>
  );
}

function ProfileForm({ initial }: { initial: SearchProfile }) {
  const save = useSaveSearchProfile();
  const [profile, setProfile] = useState<SearchProfileInput>(initial);
  // Salaries are edited as text and parsed on save.
  const [minSalary, setMinSalary] = useState(initial.minSalary?.toString() ?? "");
  const [maxSalary, setMaxSalary] = useState(initial.maxSalary?.toString() ?? "");

  const set = <K extends keyof SearchProfileInput>(key: K) => (value: SearchProfileInput[K]) =>
    setProfile((p) => ({ ...p, [key]: value }));

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    save.mutate(
      {
        ...profile,
        minSalary: minSalary.trim() === "" ? null : Number(minSalary),
        maxSalary: maxSalary.trim() === "" ? null : Number(maxSalary),
      },
      {
        onSuccess: () => toast.success("Search profile saved"),
        onError: (err) => toast.error(err.message),
      },
    );
  }

  return (
    <form onSubmit={handleSubmit} className="grid gap-6">
      <Section
        title="Job Titles"
        description="A lead's best role is the open posting that matches one of these. Close variants count (PM, Sr. Product Manager), and lookalikes don't (Product Marketing Manager is not Product Manager)."
      >
        <ChipMultiSelect
          options={JOB_TITLE_OPTIONS}
          value={profile.jobTitles}
          onChange={set("jobTitles")}
          customLabel="Add a custom job title"
          customPlaceholder="Add a title, e.g. Chief of Staff"
        />
      </Section>

      <Section
        title="Seniority"
        description="Only roles at these levels count as matches. Leave empty for any level."
      >
        <ChipMultiSelect options={[...SENIORITY_LEVELS]} value={profile.seniority} onChange={set("seniority")} />
        <ul className="grid gap-0.5 text-xs text-muted-foreground">
          {SENIORITY_LEVELS.map((level) => (
            <li key={level}>
              <span className="font-medium text-foreground">{level}:</span> {SENIORITY_HELP[level]}
            </li>
          ))}
        </ul>
      </Section>

      <Section
        title="Never show"
        description="Roles with any of these words in the title never count as matches. Internships are always left out."
      >
        <ChipMultiSelect
          options={EXCLUDE_WORD_OPTIONS}
          value={profile.excludeWords}
          onChange={set("excludeWords")}
          customLabel="Add a word to leave out"
          customPlaceholder="Add a word, e.g. Hardware"
        />
      </Section>

      <Section
        title="Who hires for your roles"
        description="The titles to look for when you want to reach someone at a company. Used on company pages, on Today, and to flag leadership news that matters to you. Founders are always suggested too."
      >
        <ContactRolesEditor
          jobTitles={profile.jobTitles}
          value={profile.contactRoles}
          onChange={set("contactRoles")}
        />
      </Section>

      <Section
        title="Industries"
        description="Shown as a reason on leads that look like these industries. It doesn't change scores or hide leads, because sources only give a rough industry."
      >
        <ChipMultiSelect
          options={INDUSTRY_OPTIONS}
          value={profile.industries}
          onChange={set("industries")}
          customLabel="Add a custom industry"
          customPlaceholder="Add an industry, e.g. Robotics"
        />
      </Section>

      <Section
        title="Geography"
        description="Leads are matched on the company's address or the posting's location. Leave empty for anywhere."
      >
        <div className="flex items-center gap-3">
          <Switch
            id="allowRemote"
            checked={profile.allowRemote}
            onCheckedChange={set("allowRemote")}
          />
          <Label htmlFor="allowRemote">Open to remote</Label>
        </div>
        <ChipMultiSelect
          options={GEOGRAPHY_OPTIONS}
          value={profile.geographies}
          onChange={set("geographies")}
          customLabel="Add a custom location"
          customPlaceholder="Add a city or state, e.g. Boston"
        />
      </Section>

      <Section
        title="Company Stage"
        description="Form D filings don't name the round, so a lead's stage is estimated from its raise size: under $5M is Seed, $5M–$20M is Series A, above that is Series B or later. Leave empty for any stage."
      >
        <ChipMultiSelect
          options={STAGE_OPTIONS}
          value={profile.companyStages}
          onChange={set("companyStages")}
        />
      </Section>

      <Section
        title="Salary (optional)"
        description="Saved for your reference. Not used for filtering yet, since filings and most job boards don't show salary reliably."
      >
        <div className="flex flex-wrap gap-4">
          <div className="grid gap-1.5">
            <Label htmlFor="minSalary">Minimum ($/year)</Label>
            <Input
              id="minSalary"
              type="number"
              min={0}
              step={1000}
              className="w-44"
              value={minSalary}
              onChange={(e) => setMinSalary(e.target.value)}
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="maxSalary">Maximum ($/year)</Label>
            <Input
              id="maxSalary"
              type="number"
              min={0}
              step={1000}
              className="w-44"
              value={maxSalary}
              onChange={(e) => setMaxSalary(e.target.value)}
            />
          </div>
        </div>
      </Section>

      <div>
        <Button type="submit" disabled={save.isPending}>
          {save.isPending ? "Saving..." : "Save profile"}
        </Button>
      </div>
    </form>
  );
}

function ContactRolesEditor({
  jobTitles,
  value,
  onChange,
}: {
  jobTitles: string[];
  value: ContactRole[];
  onChange: (value: ContactRole[]) => void;
}) {
  const roles = contactRolesFor({ contactRoles: value });
  const mine = profileFunctions({ jobTitles });
  const shown = mine.length ? mine : FUNCTION_OPTIONS;
  const defaults = (fn: string) => DEFAULT_CONTACT_ROLES.find((r) => r.function === fn)?.titles ?? [];

  function setTitles(fn: string, titles: string[]) {
    const rest = roles.filter((r) => r.function !== fn);
    onChange([...rest, { function: fn, titles }]);
  }

  return (
    <div className="grid gap-4">
      {shown.map((fn) => {
        const current = roles.find((r) => r.function === fn)?.titles ?? [];
        return (
          <div key={fn} className="grid gap-1.5">
            <p className="text-sm font-medium">{fn}</p>
            <ChipMultiSelect
              options={[...new Set([...defaults(fn), ...current])]}
              value={current}
              onChange={(titles) => setTitles(fn, titles)}
              customLabel={`Add a title that hires for ${fn.toLowerCase()}`}
              customPlaceholder="Add a title, e.g. Head of Platform"
            />
          </div>
        );
      })}
      {!mine.length && (
        <p className="text-xs text-muted-foreground">Add job titles above to see just the functions you&apos;re hiring for.</p>
      )}
      {value.length > 0 && (
        <div>
          <Button type="button" size="sm" variant="ghost" onClick={() => onChange([])}>
            Reset to the defaults
          </Button>
        </div>
      )}
    </div>
  );
}

export default function SettingsPage() {
  const { data: profile, isPending, error } = useSearchProfile();

  return (
    <div className="grid gap-6 *:min-w-0">
      <div className="grid gap-1">
        <h1 className="text-2xl font-semibold">Search Profile</h1>
        <p className="text-sm text-muted-foreground">
          Configure what &quot;relevant&quot; means for you
        </p>
      </div>
      {isPending ? (
        <p className="text-sm text-muted-foreground">Loading...</p>
      ) : error ? (
        <p className="text-sm text-destructive">Couldn&apos;t load profile: {error.message}</p>
      ) : (
        // Remount when a saved profile arrives so the form picks up server-side cleanup.
        <ProfileForm key={profile.updatedAt} initial={profile} />
      )}
    </div>
  );
}
