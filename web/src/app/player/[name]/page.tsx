import { PlayerContent } from "./player-content";

export default async function PlayerPage({
  params,
}: {
  params: Promise<{ name: string }>;
}) {
  const name = decodeURIComponent((await params).name);
  // The key starts each player afresh, so the last one's filters don't linger.
  return <PlayerContent key={name} name={name} />;
}
