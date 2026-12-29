import { BattingContent } from "./batting-content";

export const metadata = { title: "Batting" };

export default async function BattingPage({
  params,
}: {
  params: Promise<{ year: string }>;
}) {
  const { year } = await params;
  return <BattingContent key={year} year={Number(year)} />;
}
