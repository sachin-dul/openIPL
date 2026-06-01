import { notFound } from "next/navigation";
import { franchiseByCode } from "@/lib/franchises";
import { TeamContent } from "./team-content";

export default async function TeamPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  const franchise = franchiseByCode(code);
  if (!franchise) notFound();
  return <TeamContent code={franchise.code} />;
}
