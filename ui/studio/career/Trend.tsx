import { useId, useMemo, useState } from 'preact/hooks';
import { layerValue, sum, type Match, type Round } from './model';
import { useTween, useWidth } from './motion';
import { Rail } from './Rail';
import { bondUrl, enemyUrl, Icon } from './Visuals';

export interface Layered {
  id: string;
  name: string;
  peak: number;
  /** 打完最后一回合的层数，森空岛的优先 */
  end: number | null;
}
/** 整局叠过层的盟约，先按结算层数、再按最高层数排。totals 是层数来源里的总数。 */
export function layeredBonds(
  list: Round[],
  official?: Match['official'],
  totals: Array<{ bondId: string; name: string; total: number }> = [],
): Layered[] {
  const ids = new Map<string, string>();
  for (const b of totals) if (b.total > 0) ids.set(b.name, b.bondId);
  for (const row of list) for (const b of row.layers ?? row.bonds) if (b.stack != null) ids.set(b.name, b.id);
  for (const b of official?.bonds ?? []) if (b.layer != null && !ids.has(b.name)) ids.set(b.name, b.id);
  return [...ids]
    .map(([name, id]) => ({
      id,
      name,
      end: official?.bonds.find((x) => x.name === name)?.layer ?? totals.find((x) => x.name === name)?.total ?? null,
      peak: Math.max(0, ...list.map((row) => layerValue(row, name, false) ?? 0)),
    }))
    .filter((b) => b.peak > 0 || (b.end ?? 0) > 0)
    .sort((a, b) => (b.end ?? -1) - (a.end ?? -1) || b.peak - a.peak);
}

export function BondPicker({ list, value, pick }: { list: Array<{ id: string; name: string }>; value?: string; pick: (id: string) => void }) {
  return (
    <Rail class="bond-pick" label="选择盟约" value={value}>
      {list.map((b) => (
        <button type="button" class={b.id === value ? 'on' : ''} aria-pressed={b.id === value} onClick={() => pick(b.id)}>
          <Icon name={b.name} src={bondUrl(b.id)} size={20} />
          {b.name}
        </button>
      ))}
    </Rail>
  );
}

/** 最后一回合战斗中还叠过层时，走势图末尾才多一格「结算」。 */
export function hasSettle(list: Round[], bonds: Layered[]) {
  const last = list.at(-1);
  return !last || bonds.some((b) => b.end != null && b.end !== layerValue(last, b.name, false));
}

/** 没漏怪、联机时也没有兜怪的普通回合。 */
export const quietRound = (r: Round, coop: boolean) => !r.source?.isBoss && r.leaks === 0 && (!coop || r.cover === 0);

type Point = [x: number, y: number];
/** 单调三次插值：曲线平滑，但不会冲过数据点。 */
function curve(p: Point[]) {
  const n = p.length;
  if (n < 2) return n ? `M${p[0]}` : '';
  const d = p.slice(1).map((q, i) => (q[1] - p[i][1]) / (q[0] - p[i][0]));
  const m = p.map((_, i) => {
    if (!i) return d[0];
    if (i === n - 1) return d[n - 2];
    return d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]);
  });
  let path = `M${p[0]}`;
  for (let i = 0; i < n - 1; i++) {
    const h = (p[i + 1][0] - p[i][0]) / 3;
    path += `C${p[i][0] + h} ${p[i][1] + m[i] * h} ${p[i + 1][0] - h} ${p[i + 1][1] - m[i + 1] * h} ${p[i + 1]}`;
  }
  return path;
}

interface Props {
  list: Round[];
  coop: boolean;
  bond?: Layered;
  /** 末尾是否有「结算」一格 */
  settle: boolean;
  /** 点回合跳到棋盘回放；没有录像文件时不能点。 */
  replay?: (ms: number) => void;
}
export function Trend({ list, coop, bond, settle, replay }: Props) {
  const [host, W] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState(-1);
  const id = useId();
  const end = bond?.end ?? null;
  const n = list.length + (settle ? 1 : 0);
  const layers = useMemo(() => {
    const all = [...list.map((r) => (bond ? layerValue(r, bond.name, false) : null)), ...(settle ? [end] : [])];
    // 开始叠层之前只留最后一个 0，曲线从那里升起。
    const first = all.findIndex(Boolean);
    return all.map((v, i) => (i < first - 1 ? null : v));
  }, [list, bond?.name, end, settle]);
  const most = Math.max(1, ...layers.map((v) => v ?? 0));
  const level = useTween(layers.map((v) => (v ?? 0) / most), 650, 0, true);
  const [drawn] = useTween([1], 1300, 200);

  const H = Math.round(Math.min(360, Math.max(248, W * 0.4)));
  const base = H - 28,
    top = 34,
    tall = base - top,
    cw = W / n;
  const x = (i: number) => (i + 0.5) * cw;
  const leak = (r: Round) => (r.source?.isBoss ? 0 : (r.leaks ?? 0));
  const cover = (r: Round) => (r.source?.isBoss || !coop ? 0 : (r.cover ?? 0));
  const worst = Math.max(1, ...list.map((r) => leak(r) + cover(r)));
  const bar = (v: number, i: number) => {
    const grow = Math.min(1, Math.max(0, (drawn * 1.3 - i / n) * 3.4));
    return ((tall * 0.46 * v) / worst) * grow;
  };
  const wide = Math.min(20, cw * 0.4);

  // 没有盟约数据的回合断开，不连线。
  const runs: Array<Array<{ i: number; at: Point }>> = [];
  let open: (typeof runs)[number] | null = null;
  layers.forEach((v, i) => {
    if (v == null) return void (open = null);
    if (!open) runs.push((open = []));
    open.push({ i, at: [x(i), base - tall * level[i]] });
  });
  const dots = runs.flat();
  // 后面陡升时，数字往左让开曲线。
  const lean = (i: number) => (i + 1 < n && layers[i + 1] != null && (level[i + 1] - level[i]) * tall > 24 ? 9 : 0);
  const labelY = new Map(dots.filter((d) => layers[d.i]).map((d) => [d.i, d.at[1] - 12]));
  // 柱子的数字和曲线的数字挤在一起时，柱子的数字让到上方。
  const barY = list.map((r, i) => {
    const total = leak(r) + cover(r);
    if (!total) return null;
    const y = base - bar(total, i) - 8,
      other = labelY.get(i);
    return other != null && y > other - 16 && y < other + 26 ? other - 16 : y;
  });
  const shown = (i: number) => Math.min(1, Math.max(0, (drawn * n * 1.1 - i) * 1.2));
  const r = list[hover];

  return (
    <div ref={host} class="trend" style={{ height: H + 'px' }} onMouseLeave={() => setHover(-1)}>
      {W > 0 && (
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label="逐回合走势">
          <defs>
            <linearGradient id={id + 'fill'} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stop-color="#ffcc00" stop-opacity=".26" />
              <stop offset="1" stop-color="#ffcc00" stop-opacity="0" />
            </linearGradient>
            <linearGradient id={id + 'line'} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2={W} y2="0">
              <stop offset="0" stop-color="#9c7f12" />
              <stop offset=".55" stop-color="#ffcc00" />
              <stop offset="1" stop-color="#ffdf5c" />
            </linearGradient>
            <linearGradient id={id + 'boss'} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stop-color="#fff" stop-opacity="0" />
              <stop offset="1" stop-color="#fff" stop-opacity=".07" />
            </linearGradient>
            <clipPath id={id + 'reveal'}>
              <rect x="0" y="0" width={W * drawn} height={H} />
            </clipPath>
          </defs>
          {list.map((row, i) => row.source?.isBoss && <rect class="tr-boss" x={i * cw} y={top - 20} width={cw} height={base - top + 20} fill={`url(#${id}boss)`} />)}
          {hover >= 0 && <rect class="tr-band" x={hover * cw} y={top - 26} width={cw} height={base - top + 26} />}
          <line class="tr-base" x1="0" x2={W} y1={base} y2={base} />
          {list.map((row, i) => {
            const a = bar(leak(row), i),
              b = bar(cover(row), i);
            return (
              <g>
                {a > 0 && <rect class="tr-leak" x={x(i) - wide / 2} y={base - a} width={wide} height={a} />}
                {b > 0 && <rect class="tr-cover" x={x(i) - wide / 2} y={base - a - b - (a ? 2 : 0)} width={wide} height={b} />}
                {quietRound(row, coop) && <circle class="tr-quiet" cx={x(i)} cy={base} r="4.5" />}
              </g>
            );
          })}
          <g clip-path={`url(#${id}reveal)`}>
            {runs.map((run) => {
              const line = curve(run.map((d) => d.at));
              return (
                <>
                  {run.length > 1 && (
                    <path d={`${line}L${run[run.length - 1].at[0]} ${base}L${run[0].at[0]} ${base}Z`} fill={`url(#${id}fill)`} stroke="none" />
                  )}
                  <path class="tr-line" d={line} stroke={`url(#${id}line)`} />
                </>
              );
            })}
          </g>
          {list.map((row, i) => {
            const icon = row.source?.isBoss && row.source.summary.bossEnemyId;
            if (!icon) return null;
            const s = Math.min(15, cw * 0.36),
              cy = base - s - 7;
            return (
              <g opacity={shown(i)}>
                <clipPath id={id + 'b' + i}>
                  <circle cx={x(i)} cy={cy} r={s} />
                </clipPath>
                <image
                  href={enemyUrl(icon)}
                  x={x(i) - (s * 128) / 112}
                  y={cy - (s * 128) / 112}
                  width={(s * 256) / 112}
                  clip-path={`url(#${id}b${i})`}
                />
                <circle class="tr-face" cx={x(i)} cy={cy} r={s} />
              </g>
            );
          })}
          {dots.filter((d) => layers[d.i]).map((d) => (
            <circle class={'tr-dot' + (d.i === hover ? ' on' : '')} cx={d.at[0]} cy={d.at[1]} r={d.i === hover ? 5.5 : 3.5} opacity={shown(d.i)} />
          ))}
          <g class="tr-num">
            {dots.map(
              (d) =>
                !!layers[d.i] && (
                  <text x={d.at[0] - lean(d.i)} y={labelY.get(d.i)} opacity={shown(d.i)} class={d.i === n - 1 || d.i === hover ? 'on' : ''}>
                    {layers[d.i]}
                  </text>
                ),
            )}
            {list.map(
              (row, i) =>
                barY[i] != null && (
                  <text x={x(i)} y={barY[i]!} opacity={shown(i)}>
                    {leak(row) > 0 && <tspan class="is-leak">{leak(row)}</tspan>}
                    {leak(row) > 0 && cover(row) > 0 && ' '}
                    {cover(row) > 0 && <tspan class="is-cover">{cover(row)}</tspan>}
                  </text>
                ),
            )}
          </g>
          <g class="tr-axis">
            {Array.from({ length: n }, (_, i) => (
              <text x={x(i)} y={H - 8} class={i === hover ? 'on' : ''}>
                {list[i] ? (cw < 30 ? list[i].number : 'R' + list[i].number) : '结算'}
              </text>
            ))}
          </g>
        </svg>
      )}
      <div class="tr-hits">
        {list.map((row, i) => (
          <button
            type="button"
            data-round={row.number}
            aria-label={'第 ' + row.number + ' 回合'}
            aria-disabled={!replay || row.ms == null}
            onMouseEnter={() => setHover(i)}
            onFocus={() => setHover(i)}
            onBlur={() => setHover(-1)}
            onClick={() => row.ms != null && replay?.(row.ms)}
          />
        ))}
        {settle && <span />}
      </div>
      {r && <Tip r={r} coop={coop} bond={bond} layer={layers[hover]} before={layers[hover - 1]} x={x(hover)} cw={cw} W={W} play={!!replay && r.ms != null} />}
    </div>
  );
}

const TIP = 232;
interface TipProps {
  r: Round;
  coop: boolean;
  bond?: Layered;
  layer: number | null;
  before?: number | null;
  x: number;
  cw: number;
  W: number;
  play: boolean;
}
function Tip({ r, coop, bond, layer, before, x, cw, W, play }: TipProps) {
  const s = r.source?.summary,
    c = r.source?.changes,
    boss = r.source?.isBoss;
  const rows: Array<[string, preact.ComponentChildren]> = [];
  const add = (label: string, value: preact.ComponentChildren) => value != null && value !== '' && rows.push([label, value]);
  if (bond && layer) add(bond.name, <>{layer}{before != null && layer > before && <em>+{layer - before}</em>}</>);
  if (!boss) {
    add('漏怪', r.leaks != null ? <span class={r.leaks ? 'is-leak' : ''}>{r.leaks}</span> : null);
    if (coop) add('兜怪', r.cover != null ? <span class={r.cover ? 'is-cover' : ''}>{r.cover}</span> : null);
  }
  add('生命', r.hp != null ? <>{r.hp}{!!r.hpLoss && <em class="is-leak">−{r.hpLoss}</em>}</> : null);
  add('商店', r.tier != null ? <>{r.tier} 本{c?.termUp && <em>升本</em>}</> : null);
  add('花费', r.expenses ? sum(r.expenses) + ' G' : null);
  if (r.source && r.expenses) add('刷新', r.source.shop.refreshes || null);
  const words: Array<[string, string]> = [];
  if (c?.newElites.length) words.push(['新精锐', c.newElites.join('、')]);
  for (const d of c?.decisions ?? []) words.push([d.kind, d.pick]);
  const right = x + cw / 2 + 10,
    left = right + TIP > W ? Math.max(0, x - cw / 2 - 10 - TIP) : right;
  return (
    <div class="tr-tip" style={{ width: TIP + 'px', transform: `translateX(${left}px)` }}>
      <div class="tip-head">
        <b>R{r.number}</b>
        <span>{(boss ? s?.bossName : s?.enemyTypeName) ?? ''}</span>
        {play && (
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path d="M5 3.5 12 8l-7 4.5z" />
          </svg>
        )}
      </div>
      <dl>
        {rows.map(([k, v]) => (
          <div>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      {words.map(([k, v]) => (
        <p>
          <span>{k}</span>
          {v}
        </p>
      ))}
    </div>
  );
}
