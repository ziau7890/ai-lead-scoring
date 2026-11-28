"use client";

import { useState } from "react";
import type { LeadScoreResult, ScoreReason } from "@/lib/lead-scoring/schema";
import type { LeadScoreMeta } from "@/lib/lead-scoring/types";
import { ConfidenceBadge, PriorityBadge, ScoreGauge } from "./badges";
import { FACTOR_LABELS } from "./labels";

const IMPACT = {
  positive: { icon: "+", cls: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300", label: "Raises score" },
  negative: { icon: "−", cls: "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300", label: "Lowers score" },
  neutral: { icon: "•", cls: "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300", label: "Neutral" },
} as const;

function Section({ title, children, count }: { title: string; children: React.ReactNode; count?: number }) {
  return (
    <section className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
      <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-zinc-500">
        {title}
        {count !== undefined && <span className="rounded-full bg-zinc-100 px-2 text-xs dark:bg-zinc-800">{count}</span>}
      </h3>
      {children}
    </section>
  );
}

function ReasonItem({ reason }: { reason: ScoreReason }) {
  const impact = IMPACT[reason.impact];
  return (
    <li className="flex gap-3">
      <span
        className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-sm font-bold ${impact.cls}`}
        title={impact.label}
        aria-label={impact.label}
      >
        {impact.icon}
      </span>
      <div className="min-w-0">
        <p className="text-sm font-medium">{FACTOR_LABELS[reason.factor]}</p>
        <p className="text-sm text-zinc-700 dark:text-zinc-300">{reason.explanation}</p>
        <blockquote className="mt-1 border-l-2 border-zinc-300 pl-2 text-xs italic text-zinc-500 dark:border-zinc-700">
          {reason.evidence}
        </blockquote>
      </div>
    </li>
  );
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        } catch {
          /* clipboard unavailable; ignore */
        }
      }}
      className="rounded-md border border-zinc-300 px-2.5 py-1 text-xs font-medium hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-800"
    >
      {copied ? "Copied" : "Copy email"}
    </button>
  );
}

export function ScoreResult({ result, meta }: { result: LeadScoreResult; meta?: LeadScoreMeta }) {
  const positives = result.reasons.filter((r) => r.impact === "positive");
  const others = result.reasons.filter((r) => r.impact !== "positive");
  const email = `Subject: ${result.followUpEmail.subject}\n\n${result.followUpEmail.body}`;

  return (
    <div className="space-y-4" data-testid="score-result">
      <section className="flex flex-col items-center gap-5 rounded-xl border border-zinc-200 bg-white p-5 sm:flex-row sm:items-start dark:border-zinc-800 dark:bg-zinc-900">
        <ScoreGauge score={result.score} />
        <div className="min-w-0 flex-1 space-y-3 text-center sm:text-left">
          <div className="flex flex-wrap justify-center gap-2 sm:justify-start">
            <PriorityBadge priority={result.priority} />
            <ConfidenceBadge confidence={result.confidence} />
          </div>
          <p className="text-base leading-relaxed">{result.summary}</p>
          <p className="text-xs text-zinc-500">{result.confidenceRationale}</p>
        </div>
      </section>

      <section className="rounded-xl border border-indigo-200 bg-indigo-50 p-5 dark:border-indigo-500/30 dark:bg-indigo-500/10">
        <h3 className="mb-1 text-sm font-semibold uppercase tracking-wide text-indigo-700 dark:text-indigo-300">
          Recommended next action
        </h3>
        <p className="text-sm">{result.recommendedNextAction}</p>
      </section>

      <Section title="Why this score" count={result.reasons.length}>
        <ul className="space-y-4">
          {[...positives, ...others].map((r, i) => (
            <ReasonItem key={i} reason={r} />
          ))}
        </ul>
      </Section>

      <div className="grid gap-4 md:grid-cols-2">
        <Section title="Missing information" count={result.missingInformation.length}>
          {result.missingInformation.length ? (
            <ul className="list-disc space-y-1 pl-5 text-sm">
              {result.missingInformation.map((m, i) => <li key={i}>{m}</li>)}
            </ul>
          ) : (
            <p className="text-sm text-zinc-500">Nothing important is missing.</p>
          )}
        </Section>
        <Section title="Risks and concerns" count={result.risks.length}>
          {result.risks.length ? (
            <ul className="space-y-1 text-sm">
              {result.risks.map((r, i) => (
                <li key={i} className="flex gap-2">
                  <span aria-hidden className="text-rose-500">⚠</span>
                  {r}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-zinc-500">No risks flagged.</p>
          )}
        </Section>
      </div>

      <Section title="Personalized follow-up email">
        <div className="space-y-3">
          <div className="flex items-start justify-between gap-3">
            <p className="text-sm"><span className="text-zinc-500">Subject: </span><span className="font-medium">{result.followUpEmail.subject}</span></p>
            <CopyButton text={email} />
          </div>
          <pre className="whitespace-pre-wrap rounded-lg bg-zinc-50 p-4 font-sans text-sm leading-relaxed dark:bg-zinc-950">
            {result.followUpEmail.body}
          </pre>
          <p className="text-xs text-zinc-500">Review before sending. The draft only uses details the lead provided.</p>
        </div>
      </Section>

      {meta && (
        <p className="text-right text-xs text-zinc-400">
          Scored by {meta.model} in {(meta.latencyMs / 1000).toFixed(1)}s · {meta.inputTokens + meta.outputTokens} tokens
        </p>
      )}
    </div>
  );
}
