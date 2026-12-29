import { AnalysisContent } from "./analysis-content";

export const metadata = { title: "Analysis" };

export default async function AnalysisPage({
  params,
}: {
  params: Promise<{ year: string }>;
}) {
  const { year } = await params;
  return <AnalysisContent year={Number(year)} />;
}
