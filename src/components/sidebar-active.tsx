"use client";

import { usePathname } from "next/navigation";
import { SidebarView } from "./sidebar";

export function Sidebar() {
  return <SidebarView pathname={usePathname()} />;
}
