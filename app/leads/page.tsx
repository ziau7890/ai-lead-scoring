import type { Metadata } from "next";
import { SavedLeads } from "@/components/lead-scoring/saved-leads";

export const metadata: Metadata = { title: "Saved leads" };

export default function LeadsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Saved leads</h1>
        <p className="mt-1 text-sm text-zinc-500">Every scored lead, newest first.</p>
      </div>
      <SavedLeads />
    </div>
  );
}
