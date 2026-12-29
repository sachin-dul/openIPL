import type { CSSProperties, ReactNode } from "react";
import { Disc, MatchBill } from "@/components/poster";
import { PAINT, PAPER, readablePaint } from "@/lib/palette";
import { stageOf, STAGE_NAME, type SeasonMatch, type Stage, type SuperOvers } from "./season-data";

/** How far down a row a line meets it, as a CSS length in the area over both rows. */
const GAP = 26;
const upper = (share: number) => `calc((50% - ${GAP / 2}px) * ${share} - 3px)`;
const lower = (share: number) => `calc(50% + ${GAP / 2}px + (50% - ${GAP / 2}px) * ${share} - 3px)`;

function Line({ style, color = PAINT.ink }: { style: CSSProperties; color?: string }) {
  return <span aria-hidden className="absolute block" style={{ ...style, background: color }} />;
}

/**
 * The playoffs as a bracket. Since 2011 the losing side of the first qualifier
 * has had another go, and before that there were two semi-finals.
 */
export function RoadToFinal({ playoffs, superOver }: { playoffs: SeasonMatch[]; superOver: SuperOvers }) {
  const at = (stage: Stage) => playoffs.filter((m) => stageOf(m) === stage);
  const bill = (m: SeasonMatch | undefined, stretch = true) =>
    m && (
      <MatchBill
        match={m}
        label={STAGE_NAME[stageOf(m)]}
        strip={stageOf(m) === "final" ? PAINT.red : PAINT.ink}
        superOverWinner={superOver(m.season, m.match_number)}
        withPlayer={stageOf(m) === "final"}
        className={stretch ? "h-full" : ""}
      />
    );
  const [final] = at("final");
  const [first] = at("qualifier 1");
  const [knockout] = at("eliminator");
  const [second] = at("qualifier 2");
  const semis = at("semi");
  const [third] = at("third place");
  const champion = final?.winner ?? null;
  const inOrder = [...playoffs].filter((m) => m !== third).sort((a, b) => a.match_number - b.match_number);

  let bracket: ReactNode = null;
  if (final && champion && first && knockout && second) {
    bracket = (
      <Bracket columns="1fr 1fr 1fr .75fr" champion={champion}>
        <div className="z-[1] col-start-1 row-start-1">{bill(first)}</div>
        <div className="z-[1] col-start-1 row-start-2">{bill(knockout)}</div>
        <div className="relative col-start-2 row-start-1 row-end-3" style={{ margin: "0 -56px" }}>
          <p
            className="absolute inset-x-0 text-center text-[15px] font-bold"
            style={{ top: `calc(${upper(0.57)} - 25px)` }}
          >
            Winner goes straight to the final
          </p>
          <Line style={{ left: 0, right: 0, height: 6, top: upper(0.57) }} />
          <Line style={{ left: 0, width: 31, height: 6, top: upper(0.85) }} />
          <Line
            style={{ left: 25, width: 6, top: upper(0.85), height: `calc(${lower(0.22)} - ${upper(0.85)} + 6px)` }}
          />
          <Line style={{ left: 25, width: 31, height: 6, top: lower(0.22) }} />
          <Line style={{ left: 0, width: 56, height: 6, top: lower(0.7) }} />
          <Line style={{ right: 0, width: 56, height: 6, top: lower(0.44) }} />
        </div>
        <div className="z-[1] col-start-2 row-start-2">{bill(second)}</div>
        <div className="z-[1] col-start-3 row-start-1 row-end-3 flex flex-col justify-center">
          {bill(final, false)}
        </div>
      </Bracket>
    );
  } else if (final && champion && semis.length === 2) {
    bracket = (
      <Bracket columns="1fr 1fr .75fr" champion={champion}>
        <div className="z-[1] col-start-1 row-start-1">{bill(semis[0])}</div>
        <div className="z-[1] col-start-1 row-start-2">{bill(semis[1])}</div>
        <div className="relative col-start-2 row-start-1 row-end-3" style={{ marginLeft: -56 }}>
          <Line style={{ left: 0, width: 56, height: 6, top: upper(0.62) }} />
          <Line style={{ left: 0, width: 56, height: 6, top: lower(0.38) }} />
        </div>
        <div className="z-[1] col-start-2 row-start-1 row-end-3 flex flex-col justify-center">
          {bill(final, false)}
        </div>
      </Bracket>
    );
  }

  return (
    <div style={{ background: PAPER.track }}>
      {bracket && (
        <div className="sleek-scroll hidden overflow-x-auto px-6 py-[26px] min-[73rem]:block">{bracket}</div>
      )}
      <ol className={`grid justify-items-stretch p-3.5 ${bracket ? "min-[73rem]:hidden" : ""}`}>
        {inOrder.map((m, i) => (
          <li key={m.match_number}>
            {i > 0 && (stageOf(m) === "semi" ? <span className="block h-3.5" /> : <Drop />)}
            {bill(m, false)}
          </li>
        ))}
        {champion && (
          <li>
            <Drop color={PAINT.red} />
            <Champions team={champion} />
          </li>
        )}
      </ol>
      {third && (
        <div className="grid items-center gap-x-14 gap-y-2.5 px-3.5 pb-[18px] lg:grid-cols-[1fr_1fr_.75fr] lg:px-6 lg:pb-[26px]">
          {bill(third, false)}
          <p className="text-[17px] leading-[1.4] font-semibold max-lg:order-first lg:col-span-2">
            The two teams that lost in the semi-finals played each other for third place.
          </p>
        </div>
      )}
    </div>
  );
}

function Bracket({ columns, champion, children }: { columns: string; champion: string; children: ReactNode }) {
  return (
    <div
      className="grid min-w-[1000px] gap-x-14"
      style={{ gridTemplateColumns: columns, gridTemplateRows: "1fr 1fr", rowGap: GAP }}
    >
      {children}
      <div className="relative -col-end-1 row-start-1 row-end-3 flex flex-col justify-center">
        <Line style={{ left: -56, width: 60, height: 6, top: "calc(50% - 3px)" }} color={PAINT.red} />
        <Champions team={champion} />
      </div>
    </div>
  );
}

function Drop({ color = PAINT.ink }: { color?: string }) {
  return <span aria-hidden className="mx-auto block h-5 w-1.5" style={{ background: color }} />;
}

function Champions({ team }: { team: string }) {
  return (
    <div
      className="relative rotate-[1.4deg] px-3 pt-4 pb-3.5 text-center"
      style={readablePaint(team)}
    >
      <span className="flex justify-center">
        <Disc team={team} size={112} />
      </span>
      <p className="font-display mt-2.5 text-[30px] leading-[1.1]">Champions</p>
      <p className="text-[17px] leading-[1.25] font-bold">{team}</p>
    </div>
  );
}
