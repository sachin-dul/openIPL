"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { navItemsFor } from "./nav-items";

/**
 * Inline desktop nav row. Hidden below `md`; the hamburger panel in
 * <MobileMenu> takes over at smaller widths.
 */
export function SiteNav() {
  const pathname = usePathname();
  const items = navItemsFor(pathname);
  return (
    <nav className="hidden md:flex items-center gap-1">
      {items.map((it) => (
        <Link
          key={it.label}
          href={it.href}
          className={
            "px-2.5 py-1.5 rounded-md text-[13px] transition-colors " +
            (it.active
              ? "text-ipl-ink font-semibold bg-ipl-line2"
              : "text-ipl-sub font-medium hover:text-ipl-ink hover:bg-ipl-line2/60")
          }
        >
          {it.label}
        </Link>
      ))}
    </nav>
  );
}
