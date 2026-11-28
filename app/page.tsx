import { LeadScoringWorkspace } from "@/components/lead-scoring/workspace";

export default function HomePage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Score a lead</h1>
        <p className="mt-1 text-sm text-zinc-500">
          Claude rates the lead from 0 to 100 using intent, budget, timeline, authority and fit, and explains why.
        </p>
      </div>
      <LeadScoringWorkspace />
    </div>
  );
}
