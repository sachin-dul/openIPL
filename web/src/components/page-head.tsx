import { type ReactNode } from "react";

type Props = {
  title: ReactNode;
  sub?: ReactNode;
  /** Right-aligned slot — filter pills, action buttons, etc. */
  right?: ReactNode;
};

/**
 * Standard page header: 28px H1 on the left, optional secondary line beneath,
 * and an optional right-aligned slot (filter pills, export buttons, etc).
 * Lives above each page's grid and gets ~18px bottom margin.
 */
export function PageHead({ title, sub, right }: Props) {
  return (
    <div className="flex items-end justify-between flex-wrap gap-3 mb-4 sm:mb-[18px]">
      <div className="min-w-0">
        <div className="text-[22px] sm:text-[26px] lg:text-[28px] font-semibold tracking-[-0.4px] sm:tracking-[-0.6px] leading-[1.05] text-ipl-ink">
          {title}
        </div>
        {sub && <div className="text-[12px] sm:text-[13px] text-ipl-sub mt-1">{sub}</div>}
      </div>
      {right}
    </div>
  );
}
