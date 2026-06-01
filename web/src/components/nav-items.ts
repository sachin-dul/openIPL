import { LATEST_SEASON } from "@/lib/seasons";

export type NavItem = {
  label: string;
  href: string;
  active: boolean;
};

/**
 * Shared list of top-level nav items. The "Seasons" entry preserves the
 * current season when the user is already on a season page; otherwise it
 * sends them to the latest season's overview.
 */
export function navItemsFor(pathname: string): NavItem[] {
  const seasonMatch = pathname.match(/^\/season\/(\d+)/);
  const year = seasonMatch ? Number(seasonMatch[1]) : LATEST_SEASON;
  return [
    {
      label: "Seasons",
      href: `/season/${year}/overview`,
      active: pathname.startsWith("/season/") || pathname.startsWith("/match/"),
    },
    {
      label: "Players",
      href: "/players",
      active: pathname.startsWith("/players") || pathname.startsWith("/player/"),
    },
    {
      label: "Teams",
      href: "/teams",
      active: pathname.startsWith("/teams") || pathname.startsWith("/team/"),
    },
    {
      label: "Transfers",
      href: "/transfers",
      active: pathname.startsWith("/transfers"),
    },
    {
      label: "Matchup",
      href: "/matchup",
      active: pathname.startsWith("/matchup"),
    },
    { label: "H2H", href: "/h2h", active: pathname.startsWith("/h2h") },
  ];
}
