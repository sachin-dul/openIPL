import type { Metadata } from "next";
import { MatchContent } from "./match-content";

type Props = { params: Promise<{ id: string }> };

/** The page names a match once it has loaded. An address no match could have is named here. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  return /^\d+(-\d{1,3})?$/.test(id) ? {} : { title: "Match not found" };
}

export default async function MatchPage({ params }: Props) {
  const { id } = await params;
  return <MatchContent rawId={id} />;
}
