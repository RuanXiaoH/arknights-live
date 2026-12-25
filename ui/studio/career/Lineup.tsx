import { useState } from 'preact/hooks';
import type { MatchReview } from '@engine/review';
import { blankReason, roundDamage, sum, type Match, type Round, type Unit } from './model';
import { useShuffle, useTween } from './motion';
import { avatarUrl, Count, enemyUrl, equipUrl, Icon, percent, strategyUrl } from './Visuals';

interface Fight {
  number: number;
  name: string;
  icon?: string;
  units: Unit[];
  total: number | null;
  /** 我方占全队的比例，只有联机且四人伤害都测得到时才有。 */
  share: number | null;
  /** 圆环画到哪里：联机是占全队比例，单人是打掉的首领血量。 */
  ring: number | null;
  partial: boolean;
  title: string;
}
const full = (n: number) => Math.round(n).toLocaleString();

function fightsOf(match: Match, list: Round[], coop: boolean, review?: MatchReview): Fight[] {
  return list
    .filter((r) => (r.source ? r.source.isBoss : r.number >= 14))
    .map((r) => {
      const summary = r.source?.summary;
      const report = review ? roundDamage(review, r) : null;
      const saved = r.number === 14 ? match.boss14 : r.number === 15 ? match.boss15 : null;
      const last = r === list.at(-1);
      const units = report?.units ?? (last && match.units.length ? match.units : r.board);
      const total = report?.total ?? saved ?? null;
      const team = report?.team || (last && match.demoTeam) || 0;
      const share = report ? (report.share ?? null) : total != null && team ? total / team : null;
      const hp = review?.damage.find((d) => d.round === r.number)?.bossMaxHp;
      const name = summary?.bossName || '首领';
      const extra = report?.extra ?? [];
      return {
        number: r.number,
        name,
        icon: summary?.bossEnemyId ? enemyUrl(summary.bossEnemyId) : undefined,
        units,
        total,
        share,
        ring: !coop ? (total != null && hp ? Math.min(1, total / hp) : null) : share,
        partial: !!report?.partial,
        title: [
          name,
          total != null ? '本方伤害 ' + full(total) + (team ? ' / 全队 ' + full(team) : '') : '',
          extra.length ? '未对应到干员 ' + full(sum(extra.map((o) => o.damage))) : '',
        ]
          .filter(Boolean)
          .join('\n'),
      };
    });
}

/** 同名干员按出现顺序编号，换阵容时才能对上是哪一个。 */
function keysOf(units: Unit[]) {
  const seen = new Map<string, number>();
  return units.map((u) => {
    const n = (seen.get(u.name) ?? 0) + 1;
    seen.set(u.name, n);
    return u.name + n;
  });
}

export function Lineup({ match, review, list, coop }: { match: Match; review?: MatchReview; list: Round[]; coop: boolean }) {
  const [selected, setSelected] = useState<number>();
  const fights = fightsOf(match, list, coop, review);
  const fight = fights.find((f) => f.number === selected) ?? fights.at(-1);
  // 没打到首领时显示最后一回合的阵容。
  const units = fight?.units ?? list.at(-1)?.board ?? match.units;
  const measured = units.some((u) => u.damage != null);
  const own = sum(units.map((u) => u.damage ?? 0));
  const keys = keysOf(units);
  const row = useShuffle<HTMLDivElement>(keys);
  const known = match.leaks != null || (coop && match.cover != null) || !!match.file || !!match.demo;
  return (
    <section class={'stage' + (fights.length || known ? '' : ' is-plain')}>
      <div class="stage-light" aria-hidden="true">
        {fights.some((f) => f.icon) ? (
          fights.map((f) => f.icon && <img src={f.icon} class={f === fight ? 'on' : ''} />)
        ) : (
          <img src={strategyUrl(match.strategy)} class="on" />
        )}
      </div>
      <div class="stage-in">
        <div class="squad">
          <div class="sec-head">
            <h2>{fight && fight !== fights.at(-1) ? 'R' + fight.number + ' 阵容' : '最终阵容'}</h2>
            {fight?.partial && <span class="short-of">伤害记录不完整</span>}
          </div>
          <div ref={row} class="ops" style={{ '--n': Math.max(8, units.length) }}>
            {units.map((u, i) => (
              <Operator
                key={keys[i]}
                id={keys[i]}
                i={i}
                unit={u}
                share={u.damage != null && own ? (u.share ?? u.damage / own) : 0}
                measured={measured}
              />
            ))}
          </div>
        </div>
        {(fights.length > 0 || known) && (
          <div class="result">
            {fights.length > 0 && (
              <div class={'fights n' + fights.length}>
                {fights.map((f) => (
                  <Boss fight={f} on={f === fight} solo={fights.length < 2} pick={() => setSelected(f.number)} />
                ))}
              </div>
            )}
            <div class="defense">
              <Tally kind="leak" label="漏怪" v={match.leaks} why={blankReason(match, list, 'leaks')} />
              {coop && <Tally kind="cover" label="兜怪" v={match.cover} why={blankReason(match, list, 'cover')} />}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

function Operator({
  id,
  i,
  unit: u,
  share,
  measured,
}: {
  id: string;
  i: number;
  unit: Unit;
  share: number;
  measured: boolean;
}) {
  const gear = u.gear ?? [];
  return (
    <div class={'op' + (u.elite ? ' is-elite' : '') + (measured && !u.damage ? ' is-idle' : '')} data-k={id} style={{ '--i': i }}>
      <div class="op-face" title={u.name + (u.elite ? ' · 精锐' : '')}>
        <Icon name={u.name} src={u.av ? avatarUrl(u.av) : undefined} size={0} />
        {u.elite && (
          <span class="op-star" aria-hidden="true">
            ★
          </span>
        )}
      </div>
      <div class="op-gear" style={{ '--g': Math.max(2, gear.length) }}>
        {Array.from({ length: Math.max(2, gear.length) }, (_, k) => (
          <span class={gear[k] ? (/^精锐/.test(gear[k]) ? 'is-elite' : '') : 'none'}>
            {gear[k] && <Icon name={gear[k]} src={equipUrl(gear[k])} size={0} />}
          </span>
        ))}
      </div>
      <div class="op-name" title={u.name}>
        {u.name}
      </div>
      {measured && (
        <>
          <div class="op-bar">
            <i style={{ width: percent(share) }} />
          </div>
          {u.included ? (
            <div class="op-dmg dim">已合计</div>
          ) : u.damage ? (
            <>
              <div class="op-dmg" title={full(u.damage)}>
                <Count v={u.damage} delay={120 + i * 40} />
              </div>
              <div class="op-share">
                {percent(share)}
                {u.combined && <small>{u.combined} 名合计</small>}
              </div>
              {u.dps != null && (
                <div class="op-dps">
                  DPS <b>{u.dps.toLocaleString()}</b>
                </div>
              )}
            </>
          ) : (
            <div class="op-dmg dim">—</div>
          )}
        </>
      )}
    </div>
  );
}

const R = 46,
  LOOP = 2 * Math.PI * R;
function Boss({ fight: f, on, solo, pick }: { fight: Fight; on: boolean; solo: boolean; pick: () => void }) {
  const [ring] = useTween([f.ring ?? 0], 1100, 200);
  const angle = ring * 2 * Math.PI - Math.PI / 2;
  return (
    <button class={'fight' + (on ? ' on' : '')} data-boss={f.number} aria-pressed={on} disabled={solo} title={f.title} onClick={pick}>
      <span class="dial">
        <svg viewBox="0 0 104 104" aria-hidden="true">
          <circle class="ticks" cx="52" cy="52" r={R} />
          {ring > 0.002 && (
            <>
              <circle class="arc" cx="52" cy="52" r={R} stroke-dasharray={ring * LOOP + ' ' + LOOP} transform="rotate(-90 52 52)" />
              {ring < 0.995 && <circle class="tip" cx={52 + R * Math.cos(angle)} cy={52 + R * Math.sin(angle)} r="3.4" />}
            </>
          )}
        </svg>
        <span class="face">
          <Icon name={f.name} src={f.icon} size={0} />
        </span>
      </span>
      <span class="fight-no">R{f.number}</span>
      <b class="fight-dmg">{f.total != null ? <Count v={f.total} ms={1100} delay={200} /> : '—'}</b>
      {f.share != null && (
        <span class="fight-share">
          占全队 <b>{(f.share * 100).toFixed(1)}%</b>
        </span>
      )}
    </button>
  );
}

// 自绘的实心图标：漏怪是跑动的小人，姿势参照游戏里的漏怪标记；兜怪是盾牌。
const glyph = {
  leak: (
    <>
      <circle cx="10.1" cy="3.9" r="2.7" />
      <path d="M9.4 8.48A1.5 1.5 0 0 1 10.16 8.07L15.95 6.88A1.7 1.7 0 0 1 17.94 8.14L18.83 11.79A0.35 0.35 0 0 1 18.58 12.21L17.02 12.59A0.35 0.35 0 0 1 16.6 12.33L15.95 9.67A0.45 0.45 0 0 0 15.42 9.34L14.94 9.44A0.85 0.85 0 0 0 14.28 10.45L15.42 15.7A0.7 0.7 0 0 0 16.61 16.03L18.92 13.57A0.35 0.35 0 0 1 19.42 13.55L20.58 14.65A0.35 0.35 0 0 1 20.6 15.14L16.52 19.49A1.35 1.35 0 0 1 14.37 19.23L13.39 17.52A1.1 1.1 0 0 0 11.92 17.09L9.89 18.18A0.5 0.5 0 0 0 9.7 18.89L11.49 21.8A0.35 0.35 0 0 1 11.38 22.28L10.02 23.12A0.35 0.35 0 0 1 9.54 23.01L7.02 18.92A1.5 1.5 0 0 1 7.58 16.81L8.8 16.16A1.6 1.6 0 0 0 9.62 14.53L9.4 12.86A0.5 0.5 0 0 0 8.55 12.58L8.27 12.85A1.7 1.7 0 0 1 7.07 13.35L3.05 13.35A0.35 0.35 0 0 1 2.7 13L2.7 11.4A0.35 0.35 0 0 1 3.05 11.05L6.49 11.05A0.8 0.8 0 0 0 7.06 10.82z" />
    </>
  ),
  cover: <path fill-rule="evenodd" d="M12 2 3.8 5.2v6.3c0 5.1 3.4 8.8 8.2 10.5 4.8-1.7 8.2-5.4 8.2-10.5V5.2zM7.3 11.9l1.6-1.6 2.3 2.3 4.3-4.7 1.7 1.5-5.9 6.5z" />,
};
export function Glyph({ kind }: { kind: 'leak' | 'cover' }) {
  return (
    <svg class={'glyph is-' + kind} viewBox="0 0 24 24" aria-hidden="true">
      {glyph[kind]}
    </svg>
  );
}
function Tally({ kind, label, v, why }: { kind: 'leak' | 'cover'; label: string; v?: number; why?: string }) {
  return (
    <div class={'tally is-' + kind} title={v == null ? why : undefined}>
      <Glyph kind={kind} />
      <span>{label}</span>
      <b>{v == null ? '—' : <Count v={v} ms={900} delay={250} />}</b>
    </div>
  );
}
