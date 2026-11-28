"use client";

import { useRouter } from "next/navigation";

export function SignOutButton() {
  const router = useRouter();
  return (
    <button
      type="button"
      onClick={async () => {
        await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
        router.replace("/login");
        router.refresh();
      }}
      className="text-sm font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
    >
      Sign out
    </button>
  );
}
