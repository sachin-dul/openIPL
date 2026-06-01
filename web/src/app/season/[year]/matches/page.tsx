import { MatchesContent } from "./matches-content";

export default async function MatchesPage({
  params,
}: {
  params: Promise<{ year: string }>;
}) {
  const { year } = await params;
  return <MatchesContent year={Number(year)} />;
}
