"use client";

import Link from "next/link";
import type { CSSProperties } from "react";
import {
  Band,
  Disc,
  Door,
  Doors,
  ErrorStrip,
  Headline,
  Key,
  Lede,
  LoadingFigure,
  LoadingStrips,
  PageBody,
  rays,
  SectionTitle,
  teamDoor,
  Wide,
} from "@/components/poster";
import { TeamBadge } from "@/components/team-badge";
import { numberWord } from "@/lib/format";
import { FRANCHISES } from "@/lib/franchises";
import { PAINT, PAPER, teamPaint } from "@/lib/palette";
import { LATEST_SEASON, SEASONS } from "@/lib/seasons";
import { pairSubject, useLines } from "@/lib/use-line";
import { howManyTeams, lateTitles, mostRunsLost, nowAndThen, topTwo, wallLine, wallTitle } from "./findings";
import {
  cityOf,
  fullName,
  runsAfterLeaving,
  sideNotes,
  titlesOf,
  wallOrder,
  type Finish,
  type Outcome,
} from "./history";
import { PLAYOFFS } from "./parts";
import { useCareers, useFinishes } from "./use-history";

const STRIPES = `repeating-linear-gradient(135deg, ${PAPER.track} 0 3px, ${PAPER.white} 3px 6px)`;

const FINISH: Record<Outcome, { word: string; color: string }> = {
  champions: { word: "Champions", color: PAINT.marigold },
  final: { word: "Lost the final", color: PAINT.ink },
  playoffs: { word: "Playoffs", color: PLAYOFFS },
  league: { word: "Out in the league", color: PAPER.track },
};

export function TeamsContent() {
  const finishes = useFinishes();
  const all = finishes.data;
  const list = (past: boolean) => FRANCHISES.filter((f) => f.isDefunct === past);

  return (
    <>
      <Band paint="teal" under={PAPER.white}>
        <h1 className="flex flex-wrap items-end gap-x-[22px]">
          <Headline size="clamp(76px, 13vw, 176px)" color={PAINT.marigold} className="leading-[.95]!">
            {all ? howManyTeams(all) : numberWord(FRANCHISES.length, true)}
          </Headline>
          <span className="font-display text-[46px] leading-[1.1] md:text-[72px]">teams</span>
        </h1>
        <p className="mt-3.5 text-lg leading-[1.3] font-bold md:text-[21px]">
          {all ? nowAndThen(all, LATEST_SEASON) : <LoadingFigure width="16ch" />}
        </p>
      </Band>

      <Wide label="Every finish, team by team">
        <SectionTitle>{all ? wallTitle(all) : <LoadingFigure width="12ch" />}</SectionTitle>
        {finishes.status === "error" && (
          <div className="mt-5">
            <ErrorStrip />
          </div>
        )}
        {finishes.status === "loading" && <LoadingStrips rows={12} className="mt-5" />}
        {all && (
          <>
            {wallLine(all) && <Lede>{wallLine(all)}</Lede>}
            <Wall finishes={all} />
          </>
        )}
      </Wide>

      <PageBody>
        {[false, true].map((past) => (
          <section key={String(past)} className={past ? "mt-6 md:mt-8" : ""}>
            <h2 className="font-display px-4 text-[28px] leading-[1.15] md:px-0 md:text-[34px]">
              {past ? "Past teams" : "Playing now"}
            </h2>
            <div className="mt-3.5 grid grid-cols-2 gap-3.5 px-4 pt-1 md:mt-[22px] md:grid-cols-3 md:gap-x-6 md:gap-y-[26px] md:px-0 md:pt-1.5 lg:grid-cols-5">
              {list(past).map((f, i) => (
                <TeamPoster
                  key={f.code}
                  code={f.code}
                  finishes={all?.get(f.code)}
                  index={i}
                  alone={list(past).length % 2 === 1 && i === list(past).length - 1}
                  small={past}
                />
              ))}
            </div>
          </section>
        ))}
        {all && <TeamsDoors all={all} />}
      </PageBody>
    </>
  );
}

/* ── Every finish, one row for each team ───────────────────────────────── */

function Wall({ finishes }: { finishes: Map<string, Finish[]> }) {
  return (
    <>
      <table className="-mx-0.5 mt-[18px] w-[calc(100%+4px)] table-fixed border-separate border-spacing-0.5 md:-mx-[3px] md:mt-[17px] md:w-[calc(100%+6px)] md:border-spacing-[3px]">
        <caption className="sr-only">Where every team finished in every season</caption>
        <thead>
          <tr>
            <td className="w-[34px] p-0 min-[1100px]:w-[200px]" />
            {SEASONS.map((y, i) => (
              <th key={y} scope="col" className="p-0 text-center text-sm font-bold whitespace-nowrap">
                <span className="sr-only">{y}</span>
                <Link href={`/season/${y}/overview`} className="link hidden min-[1100px]:inline">
                  {y}
                </Link>
                <span aria-hidden className="min-[1100px]:hidden">
                  {i % 3 === 0 ? String(y % 100).padStart(2, "0") : ""}
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {wallOrder(finishes).map((code) => {
            const bySeason = new Map(finishes.get(code)!.map((f) => [f.season, f]));
            return (
              <tr key={code}>
                <th scope="row" className="p-0 text-left">
                  <Link
                    href={`/team/${code}`}
                    className="link flex items-center gap-2.5 text-[17px] leading-[1.15] font-extrabold"
                  >
                    <TeamBadge team={fullName(code)} size={28} />
                    <span className="max-[1099px]:sr-only">{cityOf(code)}</span>
                  </Link>
                </th>
                {SEASONS.map((y) => {
                  const f = bySeason.get(y);
                  const look = f && FINISH[f.outcome];
                  const word = look?.word ?? "Not in the IPL";
                  return (
                    <td
                      key={y}
                      title={`${cityOf(code)}, ${y}: ${word[0].toLowerCase()}${word.slice(1)}`}
                      className="h-7 p-0 md:h-[46px]"
                      style={{ background: look?.color ?? STRIPES }}
                    >
                      <span className="sr-only">{word}</span>
                      {f?.outcome === "champions" && (
                        <span aria-hidden className="hidden justify-center min-[1100px]:flex">
                          <Disc team={f.team} season={y} size={38} />
                        </span>
                      )}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
      <Key
        className="mt-[13px]"
        items={[
          ...Object.values(FINISH).map((f) => ({ label: f.word, color: f.color })),
          { label: "Not in the IPL", color: STRIPES, outline: true },
        ]}
      />
    </>
  );
}

/* ── One poster for each team ──────────────────────────────────────────── */

const TILTS = [-1.1, 0.8, -0.5, 1.2, -0.8];

function TeamPoster({
  code,
  finishes,
  index,
  alone,
  small,
}: {
  code: string;
  finishes: Finish[] | undefined;
  index: number;
  /** Last of an odd number, so it fills both columns on a phone. */
  alone: boolean;
  small: boolean;
}) {
  const name = fullName(code);
  const paint = teamPaint(name);
  const titles = finishes ? titlesOf(finishes).length : 0;
  const notes = finishes ? sideNotes(finishes, true) : [];
  const from = finishes?.[0].season;
  const to = finishes?.[finishes.length - 1].season;
  return (
    <Link
      href={`/team/${code}`}
      className={`bill flex min-w-0 flex-col items-center bg-white text-center text-ink no-underline ${
        alone ? "max-md:col-span-2" : ""
      }`}
      style={{ "--tilt": `${TILTS[index % TILTS.length]}deg` } as CSSProperties}
    >
      <span
        className={`flex justify-center self-stretch py-3 ${small ? "" : "md:py-4"}`}
        style={rays(paint.background, paint.ray, "50% 50%")}
      >
        <span className="md:hidden">
          <Disc team={name} size={small ? 84 : 100} />
        </span>
        <span className="hidden md:block">
          <Disc team={name} size={small ? 104 : 140} />
        </span>
      </span>
      <span
        className={`box-content flex min-h-10 items-center px-2 pt-2 text-[17px] leading-[1.12] font-extrabold md:px-3 ${
          small ? "" : "md:min-h-12 md:text-[21px]"
        }`}
      >
        {name}
      </span>
      <span className="px-2 pt-1 text-[15px] leading-[1.3] font-bold">
        {finishes ? (from === to ? from : `${from} to ${to}`) : <LoadingFigure width="6ch" />}
      </span>
      {notes.length > 0 && (
        <span className="px-2 text-sm leading-[1.3] text-quiet">{notes.join(". ")}</span>
      )}
      <span
        className={`mt-auto box-content flex items-end justify-center px-2 pt-2 pb-3.5 ${small ? "min-h-[52px]" : "min-h-[62px]"}`}
      >
        {!finishes ? (
          <LoadingFigure width="4ch" />
        ) : titles === 0 ? (
          <span className="text-base font-bold text-quiet">No titles</span>
        ) : (
          <span className="flex items-baseline gap-2">
            <span
              className={`font-display text-[40px] leading-none text-red ${small ? "" : "md:text-[60px]"}`}
            >
              {titles}
            </span>
            <span className="text-[17px] font-extrabold">{titles === 1 ? "title" : "titles"}</span>
          </span>
        )}
      </span>
    </Link>
  );
}

/* ── Where to go next ──────────────────────────────────────────────────── */

function TeamsDoors({ all }: { all: Map<string, Finish[]> }) {
  const careers = useCareers();
  const line = useLines();
  const pair = topTwo(wallOrder(all), all);
  const champion = [...all].find(([, f]) => f.some((s) => s.season === LATEST_SEASON && s.outcome === "champions"));
  const lost = careers.data ? mostRunsLost(runsAfterLeaving(careers.data)) : null;
  const [a, b] = pair?.codes ?? [];
  const pairLine = a && b ? line("Head to head", pairSubject(cityOf(a), cityOf(b))) : null;
  const titles = champion ? (lateTitles(champion[1]) ?? line("Titles", cityOf(champion[0]))) : null;
  return (
    <Doors>
      {pair && a && b && (
        <Door
          title={`${cityOf(a)} v ${cityOf(b)}`}
          line={[pair.line, pairLine].filter(Boolean).join(" ")}
          href={`/h2h?team1=${encodeURIComponent(fullName(a))}&team2=${encodeURIComponent(fullName(b))}`}
          {...teamDoor(fullName(b))}
        />
      )}
      <Door
        title="Who moved where"
        line={lost ?? "Every player who changed teams, season by season."}
        href="/transfers"
        background={PAINT.ink}
      />
      {champion && (
        <Door
          title={cityOf(champion[0])}
          line={titles ?? `Champions in ${LATEST_SEASON}.`}
          href={`/team/${champion[0]}`}
          {...teamDoor(fullName(champion[0]))}
        />
      )}
    </Doors>
  );
}
