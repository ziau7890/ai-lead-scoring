"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Lead } from "@/lib/lead-scoring/schema";
import type { StoredLeadScore } from "@/lib/lead-scoring/types";
import { ApiError, getLeadScoreRequest } from "./api-client";
import { formatDate } from "./labels";
import { ScoreResult } from "./score-result";

const LEAD_FIELDS: [keyof Lead, string][] = [
  ["name", "Name"], ["email", "Email"], ["company", "Company"], ["jobTitle", "Job title"],
  ["companySize", "Company size"], ["industry", "Industry"], ["budget", "Budget"],
  ["timeline", "Timeline"], ["source", "Source"], ["message", "Message"],
  ["previousInteractions", "Previous interactions"],
];

export function LeadDetail({ id }: { id: string }) {
  const [state, setState] = useState<
    { status: "loading" } | { status: "error"; error: ApiError } | { status: "done"; data: StoredLeadScore }
  >({ status: "loading" });

  useEffect(() => {
    let cancelled = false;
    getLeadScoreRequest(id)
      .then((data) => !cancelled && setState({ status: "done", data }))
      .catch((e) => !cancelled && setState({ status: "error", error: e instanceof ApiError ? e : new ApiError(0, "UNKNOWN", "Could not load this lead.") }));
    return () => {
      cancelled = true;
    };
  }, [id]);

  if (state.status === "loading") {
    return <div className="h-96 animate-pulse rounded-2xl bg-zinc-200/70 dark:bg-zinc-800" aria-busy="true" />;
  }
  if (state.status === "error") {
    return (
      <div role="alert" className="rounded-2xl border border-zinc-200 p-10 text-center dark:border-zinc-800">
        <p className="font-medium">{state.error.status === 404 ? "This lead doesn't exist" : state.error.message}</p>
        <Link href="/leads" className="mt-2 inline-block text-sm font-medium text-indigo-600 hover:underline">Back to saved leads</Link>
      </div>
    );
  }

  const { data } = state;
  const provided = LEAD_FIELDS.filter(([k]) => data.lead[k]);
  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,4fr)_minmax(0,7fr)]">
      <aside className="order-2 space-y-4 lg:order-1 lg:sticky lg:top-6 lg:self-start">
        <div className="rounded-2xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
          <h2 className="text-lg font-semibold">{data.lead.company ?? data.lead.name ?? data.lead.email ?? "Lead"}</h2>
          <p className="mb-4 text-xs text-zinc-500">Scored {formatDate(data.createdAt)}</p>
          <dl className="space-y-3 text-sm">
            {provided.map(([k, label]) => (
              <div key={k}>
                <dt className="text-xs font-medium uppercase tracking-wide text-zinc-500">{label}</dt>
                <dd className="whitespace-pre-wrap break-words">{data.lead[k]}</dd>
              </div>
            ))}
          </dl>
        </div>
      </aside>
      {/* Result first on mobile, lead details first on desktop. */}
      <div className="order-1 lg:order-2">
        <ScoreResult result={data.result} meta={data.meta} />
      </div>
    </div>
  );
}
