"use client";

import { usePathname } from "next/navigation";
import { SidebarView } from "./sidebar";

export function Sidebar({ footer }: { footer?: React.ReactNode }) {
  return <SidebarView pathname={usePathname()} footer={footer} />;
}
