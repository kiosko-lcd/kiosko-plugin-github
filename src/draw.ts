/**
 * The rows both lists draw, in the two shared list layouts (see `listLayout`),
 * the same as kiosko-plugin-gitlab's:
 *
 *   one-line   ● web-app  CI · main                      running 3 min
 *   detailed   ● CI · main
 *               running 3 min web-app · sam
 */
import { drawMore, listLayout, type Box, type Graphics, type ListLayout, type ListPlan, type ListSpec, type RenderContext } from '@kiosko/sdk';

export interface Line {
  /** Colour of the status: the dot and the status word. */
  color: string;
  title: string;
  /** Title in full ink (needs you); otherwise dimmed. */
  strong: boolean;
  /** `web-app#412`, `web-app`. */
  ref: string;
  /** The status in a word ("failed"), coloured. */
  status: string;
  /** One-line layout: the widest the status gets (a running timer), so the titles don't jump as it ticks. */
  statusWidth?: string;
  /** Detailed layout: what follows the reference on the second line (" · sam · 3 h"). */
  meta?: string;
  /** Shown dim at the right (an age): instead of the status in one line; in a detailed row much wider than tall, next to it. */
  aside?: string;
}

type Ctx = Pick<RenderContext<unknown, unknown>, 'box' | 'theme' | 'kit' | 't'>;

/** One column of a list: its box, its rows and the first item in them. */
export interface ListColumn {
  box: Box;
  plan: ListPlan;
  from: number;
}

/**
 * `listLayout` in one column or, in a tile much wider than tall, in two side
 * by side if that makes the rows taller or shows more items. "+N more" goes
 * under the second. A number of rows set by the user stays in one column.
 */
export function listColumns<L extends ListLayout>(box: Box, count: number, options: { rows?: number; layout?: string }, spec: ListSpec<L>): ListColumn[] {
  const one = listLayout(box, count, options, spec);
  const single = [{ box, plan: one, from: 0 }];
  if (options.rows || box.w < 1000 || box.w < box.h * 2.5) return single;
  const left = { ...box, w: box.w * 0.485 };
  const plan = listLayout(left, Math.ceil(count / 2), options, spec);
  const rest = count - plan.shown;
  const shown = Math.min(rest, plan.shown);
  if (shown < 1 || (plan.rowH <= one.rowH * 1.2 && plan.shown + shown <= one.shown)) return single;
  const dx = box.w - left.w;
  const right = { ...plan, rows: plan.rows.slice(0, shown).map((r) => ({ ...r, x: r.x + dx })), shown, hidden: rest - shown, more: plan.more && { ...plan.more, x: plan.more.x + dx } };
  return [
    { box: left, plan: { ...plan, hidden: 0, more: null }, from: 0 },
    { box: { ...left, x: box.x + dx }, plan: right, from: plan.shown },
  ];
}

/**
 * Paints `lines` in the rows of `plan`, then "+N more". `dots` puts the
 * status dot in front of detailed rows too (one-line rows always have it).
 */
export function drawLines(g: Graphics, ctx: Ctx, plan: ListPlan, lines: Line[], o: { dots: boolean }): void {
  const { box, theme, kit } = ctx;
  const { colors, fonts } = theme;
  const shown = lines.slice(0, plan.shown);
  const { rowH } = plan;
  const dotAt = (x: number, y: number, r: number, color: string) => {
    g.fillStyle = color;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  };
  if (plan.layout === 'detailed') {
    const ts = Math.round(rowH * 0.4);
    let ms = Math.round(rowH * 0.3);
    const dot = ts * 0.28;
    const tx = o.dots ? box.x + dot * 3.4 : box.x;
    // Room to spare: the ages in a column of their own at the right, instead of at the end of the second line.
    const age = { size: Math.round(rowH * 0.36), family: fonts.sans, color: colors.inkDim };
    const ageW = box.w >= rowH * 10 ? Math.max(0, ...shown.map((l) => (l.aside ? kit.measureTracked(g, l.aside, age) + ts : 0))) : 0;
    const right = box.x + box.w - ageW;
    const second = (l: Line) => `${l.ref}${(ageW ? l.meta?.replace(` · ${l.aside}`, '') : l.meta) ?? ''}`;
    // The second lines a bit smaller, all alike, if that keeps the longest whole.
    const longest = Math.max(1, ...shown.map((l) => kit.measureTracked(g, l.status, { size: ms, family: fonts.sans }) + ms + kit.measureTracked(g, second(l), { size: ms, family: fonts.mono })));
    ms = Math.max(Math.min(ms, 11), Math.floor(ms * Math.min(1, Math.max(0.8, (right - tx) / longest))));
    shown.forEach((l, i) => {
      const top = plan.rows[i]!.y;
      if (o.dots) dotAt(box.x + dot * 1.1, top + ts * 0.66, dot, l.color);
      const t1 = { size: ts, family: fonts.sans, color: l.strong ? colors.ink : colors.inkDim };
      kit.drawTracked(g, kit.truncate(g, l.title, right - tx, t1), tx, top + ts, t1);
      const y2 = top + ts + ms * 1.45;
      const lw = kit.drawTracked(g, l.status, tx, y2, { size: ms, family: fonts.sans, color: l.color });
      const mo = { size: ms, family: fonts.mono, color: colors.inkDim };
      kit.drawTracked(g, kit.truncate(g, second(l), right - tx - lw - ms, mo), tx + lw + ms * 0.8, y2, mo);
      if (ageW && l.aside) kit.drawTracked(g, l.aside, box.x + box.w, top + rowH * 0.45 + age.size * 0.36, { ...age, align: 'right' });
    });
    drawMore(g, ctx, plan, { indent: tx - box.x });
    return;
  }
  const ref = { size: Math.round(rowH * 0.56), family: fonts.mono };
  const lab = { size: Math.round(rowH * 0.56), family: fonts.sans };
  const right = (l: Line) => l.aside ?? l.status;
  const refW = Math.max(0, ...shown.map((l) => kit.measureTracked(g, l.ref, ref)));
  const labW = Math.max(0, ...shown.map((l) => kit.measureTracked(g, l.statusWidth ?? right(l), lab)));
  const dot = rowH * 0.2;
  const x0 = box.x + dot * 3.4;
  // References only when they leave the titles at least half the width.
  const withRef = box.x + box.w - x0 - refW - labW - rowH * 0.8 >= box.w * 0.5;
  shown.forEach((l, i) => {
    const base = plan.rows[i]!.y + rowH * 0.72;
    dotAt(box.x + dot * 1.1, base - rowH * 0.22, dot, l.color);
    if (withRef) kit.drawTracked(g, l.ref, x0, base, { ...ref, color: colors.inkDim });
    const drawn = kit.drawTracked(g, right(l), box.x + box.w, base, { ...lab, color: l.aside === undefined ? l.color : colors.inkDim, align: 'right' });
    const lw = l.statusWidth ? Math.max(drawn, kit.measureTracked(g, l.statusWidth, lab)) : drawn;
    const tx = withRef ? x0 + refW + rowH * 0.4 : x0;
    const o1 = { size: Math.round(rowH * 0.7), family: fonts.sans, color: l.strong ? colors.ink : colors.inkDim };
    kit.drawTracked(g, kit.truncate(g, l.title, box.x + box.w - lw - rowH * 0.4 - tx, o1), tx, base, o1);
  });
  drawMore(g, ctx, plan, { indent: x0 - box.x });
}
