import { OverviewContent } from "./overview-content";

export const metadata = { title: "Overview" };

export default async function OverviewPage({
  params,
}: {
  params: Promise<{ year: string }>;
}) {
  const { year } = await params;
  return <OverviewContent year={Number(year)} />;
}
