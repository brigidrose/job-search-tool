"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import styles from "./landing.module.css";

// An example company's path from raising money to a crowded job post.
// The numbers are illustrative, and the page says so.
const STOPS = [
  { short: "0", day: "Day 0", applied: 0, who: "ScoutReach finds it", event: "Zenith files a Form D: $40M raised. No role posted yet.", early: true },
  { short: "6", day: "Day 6", applied: 0, who: "ScoutReach flags it", event: "Zenith hires a new VP of Product. A PM role usually follows.", early: true },
  { short: "12", day: "Day 12", applied: 9, who: "ScoutReach alerts you", event: "The role appears on Zenith's own job board. You write to the VP.", early: true },
  { short: "21", day: "Day 21", applied: 412, who: "Everyone else arrives", event: "The role reaches the big job sites. The pile starts.", early: false },
  { short: "30", day: "Day 30", applied: 1280, who: "Everyone else", event: "Over a thousand applications. Yours arrived weeks ago.", early: false },
];

export function HiringTimeline() {
  const [index, setIndex] = useState(0);
  const cur = STOPS[index];
  const tone = cur.early ? "var(--good)" : "var(--primary)";
  return (
    <div className={cn(styles.card, "rounded-[28px] p-6 sm:p-11")}>
      <div className="flex flex-wrap items-end justify-between gap-8">
        <div className="grid min-w-0 flex-[1_1_420px] gap-2.5">
          <span className="text-[13px] font-semibold tracking-[0.08em] text-primary uppercase">The hiring timeline</span>
          <h2 className="text-4xl leading-[1.05] font-extrabold sm:text-[44px]">Most people show up on day 21.</h2>
          <p className="max-w-[44ch] text-muted-foreground">Tap a day to see how crowded the role gets.</p>
        </div>
        <div key={index} className={cn(styles.fadeIn, "text-right")} aria-live="polite">
          <div
            className="font-[family-name:var(--font-display)] text-7xl leading-none font-extrabold tabular-nums sm:text-[88px]"
            style={{ color: tone }}
          >
            {cur.applied.toLocaleString("en-US")}
          </div>
          <div className="mt-1.5 text-sm text-muted-foreground">people have applied</div>
        </div>
      </div>

      <div className="relative mt-10 flex justify-between">
        <div className="absolute inset-x-0 top-[15px] h-1 rounded-full bg-[#F3E6DE]" />
        <div
          className={cn(styles.tlFill, "absolute top-[15px] left-0 h-1 rounded-full")}
          style={{ width: `${(index / (STOPS.length - 1)) * 100}%` }}
        />
        {STOPS.map((s, k) => {
          const selected = k === index;
          const passed = k <= index;
          const color = s.early ? "var(--good)" : "var(--primary)";
          return (
            <button
              key={s.day}
              type="button"
              onClick={() => setIndex(k)}
              aria-pressed={selected}
              aria-label={`${s.day}: ${s.applied.toLocaleString("en-US")} applied`}
              className="relative z-[1] flex w-14 flex-col items-center gap-2 text-[13px] font-medium sm:w-28"
            >
              <span
                className={cn(styles.knob, "flex size-[34px] items-center justify-center rounded-full border-2 bg-white text-xs font-bold")}
                style={{
                  borderColor: passed ? color : "var(--border)",
                  background: selected ? color : "#fff",
                  color: selected ? "#fff" : passed ? color : "var(--muted-foreground)",
                  transform: selected ? "scale(1.18)" : undefined,
                }}
              >
                {s.short}
              </span>
              <span className={selected ? "text-foreground" : "text-muted-foreground"}>{s.day}</span>
            </button>
          );
        })}
      </div>

      <div
        key={`e${index}`}
        className={cn(styles.fadeIn, "mt-7 flex flex-wrap items-center gap-4 rounded-2xl px-5 py-4")}
        style={{ background: cur.early ? "rgba(42,115,82,.09)" : "rgba(181,69,42,.09)" }}
      >
        <span className="rounded-full bg-white px-2.5 py-1 text-xs font-bold" style={{ color: tone }}>
          {cur.who}
        </span>
        <span className="font-medium">{cur.event}</span>
      </div>
      <p className="mt-4 text-xs text-muted-foreground">An example company. The numbers show the pattern, not real data.</p>
    </div>
  );
}
