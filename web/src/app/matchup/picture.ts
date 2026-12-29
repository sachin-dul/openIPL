/**
 * Draws the poster on a canvas, for "Copy as a picture". It lands on the
 * clipboard as a PNG, or in the downloads folder where the browser doesn't
 * allow that (an http address other than localhost, for one).
 */
import { BALL, BALL_KEY, PAINT, PAPER, RAY, type Ball } from "@/lib/palette";
import { teamLogo } from "@/lib/teams";
import type { Act } from "./findings";
import { nameColor, outWords, phasesUsed, shortDate, totalsLine } from "./poster";
import { PHASES, strikeRate, type Rivalry } from "./rivalry";

const WIDTH = 1080;
const EDGE = 40;
const PAD = 60;
const LEFT = EDGE + PAD;
const RIGHT = WIDTH - LEFT;
const ROW = 40;
const CELL = 30;

type Poster = {
  batter: string;
  bowler: string;
  sides: { batter: string; bowler: string };
  rivalry: Rivalry;
  finding: string | null;
  chapters: Act[];
  notes: Map<string, string>;
};

function loadLogo(team: string): Promise<HTMLImageElement | null> {
  const src = teamLogo(team);
  if (!src) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = `/${src}`;
  });
}

function fonts(): { display: string; sans: string } {
  const css = getComputedStyle(document.documentElement);
  return {
    display: css.getPropertyValue("--font-shrikhand") || "Georgia",
    sans: css.getPropertyValue("--font-mukta") || "sans-serif",
  };
}

async function draw(p: Poster): Promise<Blob> {
  const { display, sans } = fonts();
  const shrikhand = (px: number) => `400 ${px}px ${display}, Georgia, serif`;
  const mukta = (px: number, weight = 700) => `${weight} ${px}px ${sans}, sans-serif`;
  await Promise.all([document.fonts.load(shrikhand(40)), document.fonts.load(mukta(20, 800))]);
  const [batterLogo, bowlerLogo] = await Promise.all([loadLogo(p.sides.batter), loadLogo(p.sides.bowler)]);

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("No canvas");

  const wrap = (text: string, font: string, width: number): string[] => {
    ctx.font = font;
    const lines: string[] = [];
    for (const word of text.split(" ")) {
      const last = lines[lines.length - 1];
      if (last && ctx.measureText(`${last} ${word}`).width <= width) lines[lines.length - 1] = `${last} ${word}`;
      else lines.push(word);
    }
    return lines;
  };
  const { phases, meetings } = p.rivalry;
  const byPhase = phasesUsed(phases).length > 1;
  const heading = p.finding ? wrap(p.finding, shrikhand(42), RIGHT - LEFT - 40) : [];
  const perRow = 14;
  const rowsOf = (tape: readonly Ball[]) => Math.max(1, Math.ceil(tape.length / perRow));

  /* One pass measures, the second paints at that height. */
  const paint = (on: boolean): number => {
    const text = (s: string, x: number, y: number, font: string, color: string, align: CanvasTextAlign = "center") => {
      if (!on) return;
      ctx.font = font;
      ctx.fillStyle = color;
      ctx.textAlign = align;
      ctx.fillText(s, x, y);
    };
    const rule = (y: number, thick: number) => {
      if (!on) return;
      ctx.fillStyle = PAINT.ink;
      ctx.fillRect(LEFT, y, RIGHT - LEFT, thick);
    };
    const name = (s: string, team: string, logo: HTMLImageElement | null, y: number, before: boolean) => {
      if (!on) return;
      const badge = logo ? 92 : 0;
      const gap = logo ? 24 : 0;
      let px = 100;
      ctx.font = shrikhand(px);
      while (px > 30 && ctx.measureText(s).width > RIGHT - LEFT - badge - gap) ctx.font = shrikhand(--px);
      const width = ctx.measureText(s).width;
      const start = (WIDTH - width - badge - gap) / 2;
      ctx.fillStyle = nameColor(team);
      ctx.textAlign = "left";
      ctx.fillText(s, before ? start + badge + gap : start, y);
      if (logo) {
        const scale = badge / Math.max(logo.width, logo.height);
        const [w, h] = [logo.width * scale, logo.height * scale];
        ctx.drawImage(logo, (before ? start : start + width + gap) + (badge - w) / 2, y - 34 - h / 2, w, h);
      }
    };

    let y = EDGE + 120;
    name(p.batter, p.sides.batter, batterLogo, y, true);
    text("against", WIDTH / 2, y + 44, mukta(21), PAINT.ink);
    name(p.bowler, p.sides.bowler, bowlerLogo, y + 136, false);
    y += 176;
    rule(y, 4);
    text(
      totalsLine(p.rivalry),
      WIDTH / 2,
      y + 46,
      mukta(32, 800),
      PAINT.ink,
    );
    y += 68;
    rule(y, 4);
    y += 24;
    for (const line of heading) {
      y += 42;
      text(line, WIDTH / 2, y, shrikhand(42), PAINT.ink);
    }
    y += heading.length > 0 ? 24 : 0;
    if (byPhase) {
      const third = (RIGHT - LEFT) / 3;
      PHASES.forEach((phase, i) => {
        const rate = strikeRate(phases[phase]);
        const x = LEFT + third * (i + 0.5);
        text(rate == null ? "–" : String(Math.round(rate)), x, y + 44, shrikhand(48), PAINT.ink);
        text(["Powerplay", "Middle overs", "Death overs"][i], x, y + 70, mukta(18), PAINT.ink);
        text(rate == null ? "no balls" : outWords(phases[phase].outs), x, y + 92, mukta(18), PAINT.ink);
      });
      y += 122;
      text("Runs per 100 balls", WIDTH / 2, y, mukta(16, 600), PAPER.quiet);
      y += 12;
    }
    let number = 0;
    for (const act of p.chapters) {
      if (act.title) {
        y += 52;
        text(act.title, WIDTH / 2, y, shrikhand(32), PAINT.red);
        if (act.line) {
          y += 28;
          text(act.line, WIDTH / 2, y, mukta(18), PAINT.ink);
        }
        y += 6;
      }
      y += 10;
      for (const m of act.meetings) {
        number += 1;
        const mid = y + 27;
        if (meetings.length > 1) text(String(number), LEFT + 34, mid, shrikhand(21), PAINT.red, "right");
        text(shortDate(m.date), LEFT + 48, mid, mukta(17), PAINT.ink, "left");
        m.tape.forEach((b, i) => {
          if (!on) return;
          const x = LEFT + 214 + (i % perRow) * (CELL + 3);
          const top = y + 5 + Math.floor(i / perRow) * (CELL + 3);
          ctx.fillStyle = BALL[b].background;
          ctx.fillRect(x, top, CELL, CELL);
          if (b === "n") {
            ctx.strokeStyle = PAPER.faint;
            ctx.strokeRect(x + 1, top + 1, CELL - 2, CELL - 2);
          }
          text(b, x + CELL / 2, top + 21, mukta(17, 800), BALL[b].color);
        });
        const how = m.out ? `, ${m.out}` : "";
        text(how, RIGHT, mid, mukta(18, 800), PAINT.red, "right");
        ctx.font = mukta(18, 800);
        text(`${m.runs} off ${m.balls}`, RIGHT - ctx.measureText(how).width, mid, mukta(18, 800), PAINT.ink, "right");
        y += ROW + (rowsOf(m.tape) - 1) * (CELL + 3);
      }
    }
    y += 34;
    let x = LEFT;
    for (const k of BALL_KEY) {
      ctx.font = mukta(16, 600);
      if (on) {
        ctx.fillStyle = k.color;
        ctx.fillRect(x, y - 13, 14, 14);
      }
      text(k.label, x + 21, y, mukta(16, 600), PAINT.ink, "left");
      x += 21 + ctx.measureText(k.label).width + 20;
    }
    text("openIPL", RIGHT, y, mukta(16, 800), PAINT.red, "right");
    return y + PAD - 10;
  };

  canvas.width = WIDTH;
  const bottom = paint(false);
  const height = bottom + EDGE;
  canvas.width = WIDTH * 2;
  canvas.height = height * 2;
  ctx.scale(2, 2);
  ctx.fillStyle = PAINT.red;
  ctx.fillRect(0, 0, WIDTH, height);
  ctx.fillStyle = RAY.red;
  for (let i = 0; i < 24; i++) {
    const at = (deg: number) => {
      const a = (deg * Math.PI) / 180;
      return [WIDTH / 2 + 4000 * Math.sin(a), 330 - 4000 * Math.cos(a)] as const;
    };
    ctx.beginPath();
    ctx.moveTo(WIDTH / 2, 330);
    ctx.lineTo(...at(i * 15 + 7.5));
    ctx.lineTo(...at(i * 15 + 15));
    ctx.fill();
  }
  ctx.fillStyle = PAPER.white;
  ctx.fillRect(EDGE, EDGE, WIDTH - 2 * EDGE, height - 2 * EDGE);
  paint(true);
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("No picture"))), "image/png"),
  );
}

export async function savePicture(p: Poster): Promise<"copied" | "saved"> {
  const blob = draw(p);
  if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
    try {
      // Safari only allows this when the promise goes in straight from the click.
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      return "copied";
    } catch {
      // Not allowed here, so save it instead.
    }
  }
  const url = URL.createObjectURL(await blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${p.batter} against ${p.bowler}.png`;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return "saved";
}
