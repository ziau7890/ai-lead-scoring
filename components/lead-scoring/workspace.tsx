"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import type { LeadInput } from "@/lib/lead-scoring/schema";
import type { ScoreLeadResponse } from "@/lib/lead-scoring/types";
import { ApiError, scoreLeadRequest } from "./api-client";
import { LeadForm } from "./lead-form";
import { ScoreResult } from "./score-result";

type State =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "error"; error: ApiError }
  | { status: "done"; data: ScoreLeadResponse };

export function LeadScoringWorkspace() {
  const [state, setState] = useState<State>({ status: "idle" });
  const abortRef = useRef<AbortController | null>(null);
  const resultRef = useRef<HTMLDivElement>(null);

  async function handleSubmit(lead: LeadInput) {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setState({ status: "loading" });
    try {
      const data = await scoreLeadRequest(lead, controller.signal);
      setState({ status: "done", data });
      requestAnimationFrame(() => resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
    } catch (e) {
      if (controller.signal.aborted) return;
      setState({ status: "error", error: e instanceof ApiError ? e : new ApiError(0, "UNKNOWN", "Something went wrong.") });
    }
  }

  const fieldErrors = state.status === "error" ? state.error.fields : undefined;

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <div className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm lg:sticky lg:top-6 lg:self-start dark:border-zinc-800 dark:bg-zinc-900">
        <LeadForm onSubmit={handleSubmit} submitting={state.status === "loading"} serverFieldErrors={fieldErrors} />
      </div>

      <div ref={resultRef} aria-live="polite" className="scroll-mt-6">
        {state.status === "idle" && (
          <div className="flex h-full min-h-64 flex-col items-center justify-center rounded-2xl border border-dashed border-zinc-300 p-8 text-center dark:border-zinc-700">
            <p className="font-medium">No lead scored yet</p>
            <p className="mt-1 max-w-sm text-sm text-zinc-500">
              Fill in what you know about the lead. The more qualification detail you give, the higher the confidence.
            </p>
          </div>
        )}

        {state.status === "loading" && (
          <div className="space-y-4" aria-busy="true">
            <p className="text-sm text-zinc-500">Claude is analysing the lead. This usually takes 5 to 20 seconds.</p>
            {[160, 80, 220, 120].map((h, i) => (
              <div key={i} className="animate-pulse rounded-xl bg-zinc-200/70 dark:bg-zinc-800" style={{ height: h }} />
            ))}
          </div>
        )}

        {state.status === "error" && (
          <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-6 dark:border-rose-500/30 dark:bg-rose-500/10">
            <p className="font-semibold text-rose-800 dark:text-rose-300">Couldn&apos;t score this lead</p>
            <p className="mt-1 text-sm text-rose-700 dark:text-rose-300">{state.error.message}</p>
            {state.error.fields && <p className="mt-1 text-sm text-rose-700 dark:text-rose-300">Fix the highlighted fields and try again.</p>}
          </div>
        )}

        {state.status === "done" && (
          <div className="space-y-3">
            {state.data.saved && state.data.id ? (
              <p className="text-sm text-zinc-500">
                Saved.{" "}
                <Link href={`/leads/${state.data.id}`} className="font-medium text-indigo-600 hover:underline dark:text-indigo-400">
                  Open this lead
                </Link>
              </p>
            ) : (
              <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
                Scored, but it couldn&apos;t be saved to the database. Copy anything you need now.
              </p>
            )}
            <ScoreResult result={state.data.result} meta={state.data.meta} />
          </div>
        )}
      </div>
    </div>
  );
}
