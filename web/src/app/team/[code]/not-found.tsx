"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { Band, Headline } from "@/components/poster";
import { TeamBadge } from "@/components/team-badge";
import { numberWord } from "@/lib/format";
import { FRANCHISES } from "@/lib/franchises";

/** `/team/XYZ`, for a code that isn't a team. */
export default function NoSuchTeam() {
  const { code } = useParams<{ code: string }>();
  const asked = decodeURIComponent(code ?? "").slice(0, 24);
  return (
    <Band at="50% 40%">
      <div className="text-center">
        <h1>
          <span className="sr-only">Team not found. </span>
          <Headline size="clamp(110px, 24vw, 260px)" className="leading-[.95]">
            Out!
          </Headline>
        </h1>
        <p className="mx-auto mt-5 max-w-[640px] text-xl leading-[1.35] font-bold text-balance md:text-[26px]">
          {asked ? `There's no team called ${asked}.` : "We can't find that team."} These are the{" "}
          {numberWord(FRANCHISES.length)} that have played in the IPL.
        </p>
        <ul className="mx-auto mt-6 flex max-w-[1000px] flex-wrap justify-center gap-2.5">
          {FRANCHISES.map((f) => (
            <li key={f.code}>
              <Link
                href={`/team/${f.code}`}
                className="flex min-h-12 items-center gap-2.5 border-2 border-ink bg-white px-3 text-base font-extrabold hover:bg-pale-light"
              >
                <TeamBadge team={f.name} size={30} />
                {f.name}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </Band>
  );
}
