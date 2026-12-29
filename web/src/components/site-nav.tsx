"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { navItemsFor } from "./nav-items";

/** Links along the header. Below `md` the full-screen <MobileMenu> takes over. */
export function SiteNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className="hidden md:flex md:gap-x-3.5 lg:gap-x-[26px]">
      {navItemsFor(pathname).map((it) => (
        <Link
          key={it.label}
          href={it.href}
          aria-current={it.active ? "page" : undefined}
          className={`border-b-[5px] pt-3 pb-2.5 text-base font-bold whitespace-nowrap lg:text-[17px] ${
            it.active
              ? "border-marigold text-white"
              : "border-transparent text-white hover:text-marigold"
          }`}
        >
          {it.label}
        </Link>
      ))}
    </nav>
  );
}
