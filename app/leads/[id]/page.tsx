import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { LeadDetail } from "@/components/lead-scoring/lead-detail";

export const metadata: Metadata = { title: "Lead" };

async function LeadDetailForParams({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <LeadDetail id={id} />;
}

export default function LeadPage({ params }: PageProps<"/leads/[id]">) {
  return (
    <div className="space-y-6">
      <Link href="/leads" className="text-sm font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-white">
        ← Saved leads
      </Link>
      {/* params are only known at request time; keep the shell static and stream the detail. */}
      <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl bg-zinc-200/70 dark:bg-zinc-800" />}>
        <LeadDetailForParams params={params} />
      </Suspense>
    </div>
  );
}
