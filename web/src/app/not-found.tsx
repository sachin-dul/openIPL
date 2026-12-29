import type { Metadata } from "next";
import { SiteShell } from "@/components/site-shell";
import { LATEST_SEASON } from "@/lib/seasons";
import { OutPage } from "./out-page";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <SiteShell>
      <OutPage
        what="page"
        ways={[
          { label: "Home", href: "/" },
          { label: "Seasons", href: `/season/${LATEST_SEASON}/overview` },
          { label: "Players", href: "/players" },
        ]}
      />
    </SiteShell>
  );
}
