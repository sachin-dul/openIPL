import type { Metadata } from "next";
import type { ReactNode } from "react";
import { SiteShell } from "@/components/site-shell";

export const metadata: Metadata = {
  title: "Teams",
  description: "Every team that has played in the IPL, with its titles and finals.",
};

export default function Layout({ children }: { children: ReactNode }) {
  return <SiteShell>{children}</SiteShell>;
}
