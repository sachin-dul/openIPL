import type { Metadata } from "next";
import type { ReactNode } from "react";
import { SiteShell } from "@/components/site-shell";
import { franchiseByCode } from "@/lib/franchises";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ code: string }>;
}): Promise<Metadata> {
  const name = franchiseByCode((await params).code)?.name;
  return name
    ? { title: name, description: `Every IPL season, final and player of ${name}.` }
    : { title: "Team" };
}

export default function Layout({ children }: { children: ReactNode }) {
  return <SiteShell>{children}</SiteShell>;
}
