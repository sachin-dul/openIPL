import { BowlingContent } from "./bowling-content";

export const metadata = { title: "Bowling" };

export default async function BowlingPage({
  params,
}: {
  params: Promise<{ year: string }>;
}) {
  const { year } = await params;
  return <BowlingContent key={year} year={Number(year)} />;
}
