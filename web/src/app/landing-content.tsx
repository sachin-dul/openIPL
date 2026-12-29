"use client";

import { Triangles } from "@/components/poster";
import { PAINT } from "@/lib/palette";
import { Countdown, Shelf } from "./home/boxes";
import { HomeDoors } from "./home/home-doors";
import { KnockGame } from "./home/knock-game";
import { Leaders } from "./home/leaders";
import { Sunburst } from "./home/sunburst";
import { Titles } from "./home/titles";

export function LandingContent() {
  return (
    <>
      <Sunburst />
      <div className="bg-pale">
        <section
          aria-label="Today's innings and today's number"
          className="on-dark bg-ink px-4 pt-[26px] pb-[34px] text-white md:px-8 md:pt-[46px] md:pb-[58px]"
        >
          <div className="mx-auto grid max-w-[1256px] items-start gap-[30px] lg:grid-cols-[minmax(0,1fr)_372px] lg:gap-16">
            <KnockGame />
            <div className="mx-auto w-full max-w-[420px]">
              <Countdown />
            </div>
          </div>
        </section>
        <Triangles color={PAINT.ink} />
      </div>
      <Shelf />
      <Leaders />
      <Titles />
      <HomeDoors />
    </>
  );
}
