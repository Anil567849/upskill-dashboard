import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { Drawer } from "@/components/drawer";
import { ErrorBoundary } from "@/components/error-boundary";
import { formatWhen, ReadTag } from "@/components/notification-bits";
import { PageHeader, PageShell } from "@/components/page-header";
import { SearchInput } from "@/components/search-input";
import { SendButton } from "@/components/send-button";
import { COOLDOWN_MS, isNotificationKind, KIND_LABEL, type NotificationKind, type SkippedSend } from "@/lib/notifications";
import { paginate, parsePage } from "@/lib/paginate";
import { getNotificationHistory, getNotificationPlan } from "@/lib/queries";

const KINDS: { kind: NotificationKind; title: string; description: string }[] = [
  {
    kind: "at_risk_nudge",
    title: "Nudge at-risk learners",
    description: "Everyone inactive for more than 3 days gets a personal reminder about the course they've stalled on.",
  },
  {
    kind: "recommendation",
    title: "Send recommended course",
    description: "Every learner gets their next recommended course and why, in case they missed it on the dashboard.",
  },
];

type SP = PageProps<"/notifications">["searchParams"];

export default function NotificationsPage({ searchParams }: PageProps<"/notifications">) {
  return (
    <PageShell>
      <PageHeader
        title="Notifications"
        description={`Send in-app messages to learners in bulk. Each learner gets the same message type at most once every ${COOLDOWN_MS / 3_600_000}h.`}
      />
      <ErrorBoundary title="Couldn't load notifications.">
        <Suspense fallback={<NotificationsSkeleton />}>
          <Content searchParams={searchParams} />
        </Suspense>
      </ErrorBoundary>
    </PageShell>
  );
}

async function Content({ searchParams }: { searchParams: SP }) {
  await connection();
  const now = new Date();
  const [sp, plans, history] = await Promise.all([
    searchParams,
    Promise.all(KINDS.map((k) => getNotificationPlan(k.kind, now))),
    getNotificationHistory(),
  ]);
  const openKind = isNotificationKind(sp.panel) ? sp.panel : null;
  const openIndex = openKind ? KINDS.findIndex((k) => k.kind === openKind) : -1;

  return (
    <div className="space-y-6">
      {/* ---- One compact card per message type ---- */}
      <div className="grid gap-4 md:grid-cols-2">
        {KINDS.map((k, i) => {
          const { send, skipped } = plans[i];
          return (
            <section key={k.kind} className="flex flex-col rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="font-semibold text-slate-900">{k.title}</h2>
              <p className="mt-1 text-sm text-slate-500">{k.description}</p>

              <div className="mt-5 flex-1">
                <p className="text-4xl font-semibold tabular-nums text-slate-900">{send.length}</p>
                <p className="text-sm text-slate-500">
                  {send.length === 1 ? "learner will receive this" : "learners will receive this"}
                  {skipped.length > 0 && <span className="text-slate-400"> · {skipped.length} messaged in the last 24h</span>}
                </p>
              </div>

              <div className="mt-5 grid items-start gap-2 sm:grid-cols-2">
                <Link
                  href={`/notifications?panel=${k.kind}`}
                  scroll={false}
                  className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50"
                >
                  View all learners
                </Link>
                <SendButton kind={k.kind} count={send.length} />
              </div>
            </section>
          );
        })}
      </div>

      {/* ---- History ---- */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <h2 className="border-b border-slate-200 px-4 py-3 font-semibold text-slate-900">Sent history</h2>
        {history.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-slate-500">Nothing sent yet.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {history.map((h) => (
              <li key={h.id} className="px-4 py-3 text-sm">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <Link href={`/students/${h.studentCode}`} className="font-medium text-slate-900 hover:underline">
                    {h.studentName}
                  </Link>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">{KIND_LABEL[h.type]}</span>
                  <ReadTag readAt={h.readAt} />
                  <span className="ml-auto text-xs text-slate-400">
                    {formatWhen(h.createdAt)} · by {h.coachName}
                  </span>
                </div>
                <p className="mt-1 text-slate-600">{h.message}</p>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* ---- Drawer: every recipient with their personal message ---- */}
      {openKind && openIndex >= 0 && (
        <RecipientsDrawer
          kind={openKind}
          title={KINDS[openIndex].title}
          plan={plans[openIndex]}
          q={typeof sp.q === "string" ? sp.q.trim() : ""}
          page={parsePage(sp.page)}
        />
      )}
    </div>
  );
}

function RecipientsDrawer({
  kind,
  title,
  plan,
  q,
  page: requestedPage,
}: {
  kind: NotificationKind;
  title: string;
  plan: { send: { code: string; name: string; message: string }[]; skipped: SkippedSend[] };
  q: string;
  page: number;
}) {
  // Will-receive first, then cooled-down; each already sorted by name.
  const everyone = [
    ...plan.send.map((s) => ({ ...s, skippedDetail: null as string | null })),
    ...plan.skipped.map((s) => ({ ...s, skippedDetail: s.detail })),
  ];
  const matching = q ? everyone.filter((r) => r.name.toLowerCase().includes(q.toLowerCase())) : everyone;
  const { items, page, totalPages, total, from, to } = paginate(matching, requestedPage);

  const href = (p: number) => {
    const sp = new URLSearchParams({ panel: kind });
    if (q) sp.set("q", q);
    if (p > 1) sp.set("page", String(p));
    return `/notifications?${sp.toString()}`;
  };

  return (
    <Drawer
      title={title}
      subtitle={`${plan.send.length} will receive · ${plan.skipped.length} skipped`}
      closeHref="/notifications"
      footer={<SendButton kind={kind} count={plan.send.length} />}
    >
      <div className="space-y-4">
        <Suspense fallback={<div className="h-9 rounded-lg bg-slate-100" />}>
          <SearchInput placeholder="Search learners…" label="Search learners by name" autoFocus />
        </Suspense>

        {items.length === 0 ? (
          <p className="rounded-lg border border-dashed border-slate-300 px-3 py-8 text-center text-sm text-slate-500">
            {q ? `No learners match “${q}”.` : "No learners to message right now."}
          </p>
        ) : (
          <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
            {items.map((r) => (
              <li key={r.code} className="px-4 py-3 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <Link href={`/students/${r.code}`} className="font-medium text-slate-900 hover:underline">
                    {r.name}
                  </Link>
                  {r.skippedDetail ? (
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-500">{r.skippedDetail}</span>
                  ) : (
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">Will receive</span>
                  )}
                </div>
                <p className={`mt-1 ${r.skippedDetail ? "text-slate-400" : "text-slate-600"}`}>{r.message}</p>
              </li>
            ))}
          </ul>
        )}

        {total > 0 && (
          <nav aria-label="Pagination" className="flex items-center justify-between gap-3 text-sm">
            <span className="text-slate-500">
              Showing {from}–{to} of {total}
            </span>
            <span className="flex items-center gap-2">
              <PageLink href={href(page - 1)} disabled={page <= 1}>
                ← Prev
              </PageLink>
              <span className="tabular-nums text-slate-500">
                {page} / {totalPages}
              </span>
              <PageLink href={href(page + 1)} disabled={page >= totalPages}>
                Next →
              </PageLink>
            </span>
          </nav>
        )}
      </div>
    </Drawer>
  );
}

function PageLink({ href, disabled, children }: { href: string; disabled: boolean; children: React.ReactNode }) {
  const cls = "rounded-lg border px-3 py-1.5 font-medium";
  return disabled ? (
    <span aria-disabled="true" className={`${cls} border-slate-200 text-slate-300`}>
      {children}
    </span>
  ) : (
    <Link href={href} scroll={false} replace className={`${cls} border-slate-300 text-slate-700 hover:bg-slate-50`}>
      {children}
    </Link>
  );
}

function NotificationsSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading notifications">
      <div className="grid gap-4 md:grid-cols-2">
        <div className="h-56 animate-pulse rounded-xl bg-slate-200" />
        <div className="h-56 animate-pulse rounded-xl bg-slate-200" />
      </div>
      <div className="h-40 animate-pulse rounded-xl bg-slate-200" />
    </div>
  );
}
