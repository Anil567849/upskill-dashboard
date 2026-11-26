import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getCoach } from "@/lib/auth/session";
import { LoginForm } from "@/components/login-form";

export const metadata: Metadata = { title: "Sign in · Upskill" };

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <main className="grid min-h-screen place-items-center px-4 py-10">
      <div className="w-full max-w-sm space-y-6">
        <div className="text-center">
          <span className="mx-auto grid size-11 place-items-center rounded-xl bg-indigo-600 text-lg font-bold text-white">U</span>
          <h1 className="mt-4 text-2xl font-semibold text-slate-900">Sign in to Upskill</h1>
          <p className="mt-1 text-sm text-slate-500">Coach dashboard</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <Suspense fallback={<div className="h-64" />}>
            <Form searchParams={searchParams} />
          </Suspense>
        </div>
      </div>
    </main>
  );
}

async function Form({ searchParams }: { searchParams: PageProps<"/login">["searchParams"] }) {
  const { next } = await searchParams;
  if (await getCoach()) redirect("/"); // already signed in (verified against the DB)
  return <LoginForm next={typeof next === "string" ? next : "/"} />;
}
