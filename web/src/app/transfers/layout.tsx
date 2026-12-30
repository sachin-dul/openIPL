import type { Metadata } from "next";
import type { ReactNode } from "react";
import { SiteShell } from "@/components/site-shell";

export const metadata: Metadata = {
  title: "Transfers",
  description: "Every bid at the latest IPL auction, and who moved to which team from season to season.",
};

export default function Layout({ children }: { children: ReactNode }) {
  return <SiteShell>{children}</SiteShell>;
}
