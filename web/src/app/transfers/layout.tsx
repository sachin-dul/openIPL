import type { Metadata } from "next";
import type { ReactNode } from "react";
import { SiteShell } from "@/components/site-shell";

export const metadata: Metadata = {
  title: "Transfers",
  description: "Who moved to which team between one IPL season and the next.",
};

export default function Layout({ children }: { children: ReactNode }) {
  return <SiteShell>{children}</SiteShell>;
}
