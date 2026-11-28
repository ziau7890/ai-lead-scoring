"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { Priority } from "@/lib/lead-scoring/schema";
import type { StoredLeadScore } from "@/lib/lead-scoring/types";
import { ApiError, listLeadScoresRequest } from "./api-client";
import { PriorityBadge, scoreColor } from "./badges";
import { formatDate } from "./labels";

const FILTERS: (Priority | "all")[] = ["all", "high", "medium", "low"];

export function SavedLeads() {
  const [filter, setFilter] = useState<Priority | "all">("all");
  const [items, setItems] = useState<StoredLeadScore[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (opts: { reset: boolean; cursor?: string | null; priority: Priority | "all" }) => {
    setLoading(true);
    setError(null);
    try {
      const page = await listLeadScoresRequest({ cursor: opts.cursor, priority: opts.priority });
      setItems((prev) => (opts.reset ? page.items : [...prev, ...page.items]));
      setCursor(page.nextCursor);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not load leads.");
    } finally {
      setLoading(false);
    }
  }, []);

  // Initial load. State is only set in the promise callbacks (no synchronous setState in the effect).
  useEffect(() => {
    let cancelled = false;
    listLeadScoresRequest({ priority: "all" })
      .then((page) => {
        if (cancelled) return;
        setItems(page.items);
        setCursor(page.nextCursor);
      })
      .catch((e) => !cancelled && setError(e instanceof ApiError ? e.message : "Could not load leads."))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, []);

  function changeFilter(next: Priority | "all") {
    if (next === filter) return;
    setFilter(next);
    setItems([]);
    void load({ reset: true, priority: next });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Filter by priority">
        {FILTERS.map((f) => (
          <button
            key={f}
            role="tab"
            aria-selected={filter === f}
            onClick={() => changeFilter(f)}
            className={`rounded-full px-3 py-1 text-sm font-medium capitalize ring-1 ring-inset transition ${
              filter === f
                ? "bg-indigo-600 text-white ring-indigo-600"
                : "ring-zinc-300 hover:bg-zinc-100 dark:ring-zinc-700 dark:hover:bg-zinc-800"
            }`}
          >
            {f}
          </button>
        ))}
      </div>

      {error && (
        <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">{error}</p>
      )}

      <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
        {!loading && !error && items.length === 0 ? (
          <div className="p-10 text-center">
            <p className="font-medium">No scored leads{filter !== "all" ? ` with ${filter} priority` : ""} yet</p>
            <Link href="/" className="mt-2 inline-block text-sm font-medium text-indigo-600 hover:underline dark:text-indigo-400">
              Score a lead
            </Link>
          </div>
        ) : (
          <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {items.map((item) => (
              <li key={item.id}>
                <Link href={`/leads/${item.id}`} className="flex items-center gap-4 px-5 py-4 hover:bg-zinc-50 dark:hover:bg-zinc-800/50">
                  <span className={`w-12 text-2xl font-bold tabular-nums ${scoreColor(item.result.score)}`}>{item.result.score}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">
                      {item.lead.company ?? item.lead.name ?? item.lead.email ?? "Unnamed lead"}
                      {item.lead.jobTitle && <span className="font-normal text-zinc-500"> · {item.lead.jobTitle}</span>}
                    </p>
                    <p className="truncate text-sm text-zinc-500">{item.result.summary}</p>
                  </div>
                  <div className="hidden shrink-0 flex-col items-end gap-1 sm:flex">
                    <PriorityBadge priority={item.result.priority} />
                    <span className="text-xs text-zinc-400">{formatDate(item.createdAt)}</span>
                  </div>
                </Link>
              </li>
            ))}
            {loading &&
              [0, 1, 2].map((i) => (
                <li key={`s${i}`} className="px-5 py-4">
                  <div className="h-10 animate-pulse rounded bg-zinc-200/70 dark:bg-zinc-800" />
                </li>
              ))}
          </ul>
        )}
      </div>

      {cursor && !loading && (
        <button
          onClick={() => load({ reset: false, cursor, priority: filter })}
          className="w-full rounded-lg border border-zinc-300 py-2 text-sm font-medium hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-800"
        >
          Load more
        </button>
      )}
    </div>
  );
}
