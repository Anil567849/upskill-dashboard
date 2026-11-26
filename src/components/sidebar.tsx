import Link from "next/link";

const NAV = [
  {
    href: "/",
    label: "Home",
    icon: "M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1v-9.5Z",
  },
  {
    href: "/students",
    label: "Students",
    icon: "M16 19v-1a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v1M9 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm13 9v-1a4 4 0 0 0-3-3.87M16 4.13a3 3 0 0 1 0 5.74",
  },
  {
    href: "/courses",
    label: "Courses",
    icon: "M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5v14Zm0 0A2.5 2.5 0 0 0 6.5 22H20v-5",
  },
  {
    href: "/notifications",
    label: "Notifications",
    icon: "M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9Zm4.3 13a1.94 1.94 0 0 0 3.4 0",
  },
] as const;

export const isActive = (href: string, pathname: string | null) =>
  pathname !== null && (href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`));

/** Pure markup; the active link is passed in so it can render with or without the router. */
export function SidebarView({ pathname, footer }: { pathname: string | null; footer?: React.ReactNode }) {
  return (
    <aside className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur lg:h-screen lg:w-60 lg:shrink-0 lg:border-r lg:border-b-0">
      <div className="flex items-center gap-3 px-4 py-3 lg:h-full lg:flex-col lg:items-stretch lg:gap-6 lg:px-4 lg:py-6">
        <Link href="/" className="flex items-center gap-2 lg:px-2">
          <span className="grid size-8 place-items-center rounded-lg bg-indigo-600 text-sm font-bold text-white">U</span>
          <span className="hidden leading-tight sm:block">
            <span className="block font-semibold text-slate-900">Upskill</span>
            <span className="block text-xs text-slate-500">Coach dashboard</span>
          </span>
        </Link>

        <nav aria-label="Main" className="min-w-0 flex-1 overflow-x-auto">
          <ul className="flex justify-end gap-0.5 sm:justify-start sm:gap-1 lg:flex-col">
            {NAV.map((item) => {
              const active = isActive(item.href, pathname);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={`flex flex-col items-center gap-0.5 rounded-lg px-2.5 py-1.5 text-[11px] font-medium transition sm:flex-row sm:gap-2.5 sm:px-3 sm:py-2 sm:text-sm ${
                      active ? "bg-indigo-50 text-indigo-700" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                    }`}
                  >
                    <svg
                      aria-hidden
                      viewBox="0 0 24 24"
                      className="size-4 shrink-0"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={2}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d={item.icon} />
                    </svg>
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        {footer}
      </div>
    </aside>
  );
}
