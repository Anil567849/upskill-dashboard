import { logoutAction } from "@/app/auth-actions";
import { getCoach } from "@/lib/auth/session";

/** Signed-in coach + Log out. Full card in the desktop sidebar, icon-only in the mobile top bar. */
export async function CoachMenu() {
  const coach = await getCoach();
  if (!coach) return null;
  const initials = coach.name
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="flex items-center gap-3 lg:border-t lg:border-slate-200 lg:pt-4">
      <span aria-hidden className="hidden size-9 shrink-0 place-items-center rounded-full bg-slate-200 text-xs font-semibold text-slate-700 lg:grid">
        {initials}
      </span>
      <div className="hidden min-w-0 flex-1 leading-tight lg:block">
        <p className="truncate text-sm font-medium text-slate-900">{coach.name}</p>
        <p className="truncate text-xs text-slate-500" title={coach.email}>
          {coach.centerName}
        </p>
      </div>
      <form action={logoutAction}>
        <button
          type="submit"
          title="Log out"
          aria-label={`Log out ${coach.name}`}
          className="grid size-9 place-items-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
        >
          <svg aria-hidden viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />
          </svg>
        </button>
      </form>
    </div>
  );
}
