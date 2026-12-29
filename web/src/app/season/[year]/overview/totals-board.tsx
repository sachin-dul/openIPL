import { Key, Lede, ScoreBoard, SectionTitle, Wide } from "@/components/poster";
import { CHART, PAINT, PAPER } from "@/lib/palette";
import { usePhone } from "@/lib/use-phone";
import type { TotalsStory } from "./findings";

/** Every total ever made, with this season's new ones picked out. */
export function TotalsBoard({ story, season }: { story: TotalsStory; season: number }) {
  const phone = usePhone();
  const { counts, fresh, from, to, title, line, foot, hasGaps } = story;
  const shown = fresh.filter((r) => r >= from && r <= to);
  return (
    <Wide label={title}>
      <SectionTitle>{title}</SectionTitle>
      <Lede>{line}</Lede>
      <div className="mt-5 [&_span]:text-[13px] md:[&_span]:text-[15px]">
        <ScoreBoard
          counts={counts}
          from={from}
          to={to}
          columns={25}
          phoneColumns={10}
          height={phone ? 32 : 40}
          marked={new Set(shown)}
          fadeNever
          label={`How often each team total from ${from} to ${to} has been made. New in ${season}: ${
            shown.join(", ") || "none"
          }.`}
        />
      </div>
      <Key
        className="mt-4"
        items={[
          ...(shown.length > 0 ? [{ label: `First made in ${season}`, color: PAINT.marigold }] : []),
          { label: "Made often", color: CHART.high },
          { label: "Made once", color: CHART.low },
          ...(hasGaps ? [{ label: "Never made", color: PAPER.white, outline: true }] : []),
        ]}
      />
      {foot && <p className="mt-3.5 text-[17px] leading-[1.4] font-bold">{foot}</p>}
    </Wide>
  );
}
