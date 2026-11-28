import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in", robots: { index: false } };

export default function LoginPage() {
  return (
    <div className="mx-auto mt-16 max-w-sm rounded-2xl border border-zinc-200 bg-white p-8 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
      <h1 className="text-xl font-bold">Sign in</h1>
      <p className="mb-6 mt-1 text-sm text-zinc-500">Lead data is private to your team.</p>
      <Suspense>
        <LoginForm />
      </Suspense>
    </div>
  );
}
