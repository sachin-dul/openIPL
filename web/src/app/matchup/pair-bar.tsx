"use client";

import type { ReactNode } from "react";
import { Button } from "@/components/poster";

/**
 * The yellow strip on top of Matchup and Head to head: the page name, two
 * pickers and the swap button between them.
 */
export function PairBar({
  title,
  left,
  right,
  onSwap,
  swapOnPhone = true,
  children,
}: {
  title: string;
  left: ReactNode;
  right: ReactNode;
  onSwap: () => void;
  /** Matchup has no room for it on phones, so it sits in a fold there. */
  swapOnPhone?: boolean;
  /** More buttons, at the far right. */
  children?: ReactNode;
}) {
  const tall = "min-h-12 justify-center md:min-h-12";
  return (
    <div className="bg-marigold px-4 py-3.5 md:px-8 md:py-4">
      <div className="mx-auto flex max-w-[1256px] flex-wrap items-center gap-x-6 gap-y-3">
        <h1 className="font-display w-full text-[30px] leading-[1.1] md:w-auto md:text-4xl">{title}</h1>
        <div className="flex min-w-0 flex-[1_1_100%] flex-wrap items-stretch gap-2.5 lg:flex-[1_1_520px] lg:flex-nowrap">
          <div className="min-w-0 flex-1">{left}</div>
          <Button solid className={`${tall} max-md:hidden`} onClick={onSwap}>
            Swap
          </Button>
          <div className="min-w-0 flex-1">{right}</div>
        </div>
        <div className={`flex w-full gap-2.5 md:w-auto max-md:[&>*]:flex-auto ${children ? "" : "md:hidden"}`}>
          {swapOnPhone && (
            <Button solid className={`${tall} md:hidden`} onClick={onSwap}>
              Swap
            </Button>
          )}
          {children}
        </div>
      </div>
    </div>
  );
}
