import type { ReactNode } from "react";
import { SiteFooter } from "./site-footer";
import { SiteHeader } from "./site-header";

/**
 * Header, page and footer. Pages fill the whole width: open with a <Band>,
 * then put sheets in a <PageBody>, both from "@/components/poster".
 */
export function SiteShell({ tabs, children }: { tabs?: ReactNode; children: ReactNode }) {
  return (
    <>
      <a
        href="#main"
        className="absolute top-0 left-0 z-[70] -translate-y-full bg-marigold px-4 py-3 font-extrabold text-ink focus:translate-y-0"
      >
        Skip to the page
      </a>
      <SiteHeader />
      {tabs}
      <main id="main" tabIndex={-1} className="w-full flex-1 focus-visible:outline-none">
        {children}
      </main>
      <SiteFooter />
    </>
  );
}
