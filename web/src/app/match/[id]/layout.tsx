import type { Metadata } from "next";
import type { ReactNode } from "react";
import { SiteShell } from "@/components/site-shell";

export const metadata: Metadata = {
  title: "Match",
  description: "A full IPL scorecard with every over, partnership and wicket.",
};

export default function Layout({ children }: { children: ReactNode }) {
  return <SiteShell>{children}</SiteShell>;
}
