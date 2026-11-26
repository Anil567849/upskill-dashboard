import { Suspense } from "react";
import { CoachMenu } from "@/components/coach-menu";
import { Sidebar } from "@/components/sidebar-active";
import { SidebarView } from "@/components/sidebar";

/** Everything signed-in coaches see: sidebar + page. /login lives outside this group. */
export default function DashboardLayout({ children }: LayoutProps<"/">) {
  // The coach menu reads the session cookie, so it streams in behind its own boundary.
  const footer = (
    <Suspense fallback={<div className="size-9 lg:h-14 lg:w-full" />}>
      <CoachMenu />
    </Suspense>
  );
  return (
    <div className="lg:flex">
      {/* usePathname suspends on dynamic routes; fallback is the same nav without the highlight */}
      <Suspense fallback={<SidebarView pathname={null} footer={footer} />}>
        <Sidebar footer={footer} />
      </Suspense>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
