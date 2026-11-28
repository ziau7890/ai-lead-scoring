"use client";

import { useState } from "react";
import { z } from "zod";
import { COMPANY_SIZES, LeadInputSchema, type LeadInput } from "@/lib/lead-scoring/schema";

type FieldName = keyof LeadInput;
type FieldErrors = Partial<Record<FieldName | "form", string>>;

const EMPTY: Record<FieldName, string> = {
  name: "", email: "", company: "", jobTitle: "", companySize: "", industry: "",
  budget: "", timeline: "", source: "", message: "", previousInteractions: "",
};

const SOURCES = ["Demo request form", "Pricing page", "Referral", "Webinar", "Trade show", "Content download", "Cold outbound", "Partner"];

const inputCls =
  "w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm shadow-sm outline-none transition placeholder:text-zinc-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 aria-invalid:border-rose-500 dark:border-zinc-700 dark:bg-zinc-900";

function Field({
  label, name, error, hint, children,
}: { label: string; name: FieldName; error?: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <label htmlFor={name} className="block text-sm font-medium">{label}</label>
      {children}
      {error ? (
        <p id={`${name}-error`} className="text-xs text-rose-600">{error}</p>
      ) : hint ? (
        <p className="text-xs text-zinc-500">{hint}</p>
      ) : null}
    </div>
  );
}

export function LeadForm({
  onSubmit, submitting, serverFieldErrors,
}: {
  onSubmit: (lead: LeadInput) => void;
  submitting: boolean;
  serverFieldErrors?: Record<string, string[] | undefined>;
}) {
  const [values, setValues] = useState(EMPTY);
  const [errors, setErrors] = useState<FieldErrors>({});

  const allErrors: FieldErrors = { ...errors };
  for (const [k, v] of Object.entries(serverFieldErrors ?? {})) {
    if (v?.[0] && !allErrors[k as FieldName]) allErrors[k as FieldName] = v[0];
  }

  const set = (name: FieldName) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    setValues((v) => ({ ...v, [name]: e.target.value }));
    if (errors[name] || errors.form) setErrors((er) => ({ ...er, [name]: undefined, form: undefined }));
  };

  const common = (name: FieldName) => ({
    id: name,
    name,
    value: values[name],
    onChange: set(name),
    disabled: submitting,
    "aria-invalid": Boolean(allErrors[name]) || undefined,
    "aria-describedby": allErrors[name] ? `${name}-error` : undefined,
    className: inputCls,
  });

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = LeadInputSchema.safeParse(values);
    if (!parsed.success) {
      const flat = z.flattenError(parsed.error);
      const next: FieldErrors = {};
      for (const [k, v] of Object.entries(flat.fieldErrors)) if (v?.[0]) next[k as FieldName] = v[0];
      // The "at least one of email/company/message" rule is reported on email; surface it at form level too.
      if (next.email?.startsWith("Provide at least")) {
        next.form = next.email;
        delete next.email;
      }
      setErrors(next);
      return;
    }
    // Send the raw values; the server re-validates with the same schema.
    onSubmit(values as LeadInput);
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5" aria-label="Lead details">
      <fieldset className="grid gap-4 sm:grid-cols-2" disabled={submitting}>
        <legend className="col-span-full mb-1 text-sm font-semibold uppercase tracking-wide text-zinc-500">Contact</legend>
        <Field label="Name" name="name" error={allErrors.name}>
          <input {...common("name")} autoComplete="name" placeholder="Jane Doe" />
        </Field>
        <Field label="Email" name="email" error={allErrors.email}>
          <input {...common("email")} type="email" autoComplete="email" placeholder="jane@company.com" />
        </Field>
        <Field label="Company" name="company" error={allErrors.company}>
          <input {...common("company")} autoComplete="organization" placeholder="Acme Inc." />
        </Field>
        <Field label="Job title" name="jobTitle" error={allErrors.jobTitle}>
          <input {...common("jobTitle")} autoComplete="organization-title" placeholder="VP Operations" />
        </Field>
      </fieldset>

      <fieldset className="grid gap-4 sm:grid-cols-2" disabled={submitting}>
        <legend className="col-span-full mb-1 text-sm font-semibold uppercase tracking-wide text-zinc-500">Qualification</legend>
        <Field label="Company size" name="companySize" error={allErrors.companySize}>
          <select {...common("companySize")}>
            <option value="">Unknown</option>
            {COMPANY_SIZES.map((s) => <option key={s} value={s}>{s} employees</option>)}
          </select>
        </Field>
        <Field label="Industry" name="industry" error={allErrors.industry}>
          <input {...common("industry")} placeholder="Logistics" />
        </Field>
        <Field label="Budget" name="budget" error={allErrors.budget}>
          <input {...common("budget")} placeholder="$40k/year approved" />
        </Field>
        <Field label="Purchasing timeline" name="timeline" error={allErrors.timeline}>
          <input {...common("timeline")} placeholder="Next quarter" />
        </Field>
        <Field label="Lead source" name="source" error={allErrors.source}>
          <input {...common("source")} list="lead-sources" placeholder="Demo request form" />
          <datalist id="lead-sources">{SOURCES.map((s) => <option key={s} value={s} />)}</datalist>
        </Field>
      </fieldset>

      <fieldset className="space-y-4" disabled={submitting}>
        <Field label="Message from the lead" name="message" error={allErrors.message}>
          <textarea {...common("message")} rows={4} placeholder="What did they ask for? Paste their message." />
        </Field>
        <Field label="Previous interactions" name="previousInteractions" error={allErrors.previousInteractions} hint="Calls, emails, events, content downloads, and how they went.">
          <textarea {...common("previousInteractions")} rows={3} />
        </Field>
      </fieldset>

      {allErrors.form && (
        <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">
          {allErrors.form}
        </p>
      )}

      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting && <span aria-hidden className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />}
          {submitting ? "Scoring…" : "Score lead"}
        </button>
        <button
          type="button"
          disabled={submitting}
          onClick={() => { setValues(EMPTY); setErrors({}); }}
          className="rounded-lg px-3 py-2.5 text-sm font-medium text-zinc-600 hover:bg-zinc-100 disabled:opacity-60 dark:text-zinc-300 dark:hover:bg-zinc-800"
        >
          Clear
        </button>
        <p className="ml-auto text-xs text-zinc-500">Email, company, or message is required.</p>
      </div>
      <p className="text-xs text-zinc-500">
        Scoring uses business information only. Don&apos;t enter personal details such as age, gender, health, or religion.
      </p>
    </form>
  );
}
