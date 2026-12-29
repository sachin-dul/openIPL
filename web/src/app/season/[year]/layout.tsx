import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { SeasonProvider } from "@/components/season-context";
import { SeasonSubNav } from "@/components/season-sub-nav";
import { SiteShell } from "@/components/site-shell";
import { isValidSeason } from "@/lib/seasons";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ year: string }>;
}): Promise<Metadata> {
  const { year } = await params;
  return {
    title: { default: `IPL ${year}`, template: `%s, IPL ${year} | openIPL` },
    description: `IPL ${year}: the points table, every match, and who did what with bat and ball.`,
  };
}

export default async function SeasonLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ year: string }>;
}) {
  const { year: yearStr } = await params;
  const year = Number(yearStr);
  if (!Number.isFinite(year) || !isValidSeason(year)) {
    notFound();
  }

  return (
    <SeasonProvider season={year}>
      <SiteShell tabs={<SeasonSubNav year={year} />}>{children}</SiteShell>
    </SeasonProvider>
  );
}
