import { useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { MatchReview } from '@engine/review';
import bands from './bands.json';
import { Glyph } from './Lineup';
import type { Match } from './model';
import { BondPicker, type Layered } from './Trend';
import { avatarUrl, bondUrl, Count, enemyUrl, equipUrl, Icon, percent, short, Strategy } from './Visuals';

const bandName: Record<string, string> = Object.fromEntries(Object.entries(bands as Record<string, string>).map(([name, id]) => [id, name]));

/** 层数来源与队友对比，两个标签页。 */
export function Breakdown({
  match,
  review,
  bonds,
  bond,
  pick,
}: {
  match: Match;
  review: MatchReview;
  /** 走势图里的盟约，两处的选项和顺序保持一致。 */
  bonds: Layered[];
  bond?: string;
  pick: (id: string) => void;
}) {
  const sources = useMemo(() => {
    const at = (id: string) => (bonds.findIndex((b) => b.id === id) + 1 || Infinity);
    return (review.covenantAttribution?.bonds ?? []).filter((b) => b.total > 0).sort((a, b) => at(a.bondId) - at(b.bondId) || b.total - a.total);
  }, [review, bonds]);
  const team = match.mode === '联机' && review.teamProfiles.length > 1;
  const tabs = [
    ...(sources.length ? [{ key: 'source', label: '层数来源' }] : []),
    ...(team ? [{ key: 'team', label: '队友对比' }] : []),
  ];
  const [chosen, setChosen] = useState('');
  const tab = tabs.find((t) => t.key === chosen) ?? tabs[0];
  const bar = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const on = bar.current?.querySelector<HTMLElement>('.on');
    if (!on) return;
    bar.current!.style.setProperty('--x', on.offsetLeft + 'px');
    bar.current!.style.setProperty('--w', on.offsetWidth + 'px');
  }, [tab?.key, tabs.length]);
  if (!tab) return null;
  const current = sources.find((b) => b.bondId === bond) ?? sources[0];
  return (
    <section class="breakdown">
      <div class="bd-head">
        <div ref={bar} class="tabs" role="tablist">
          {tabs.map((t) => (
            <button role="tab" aria-selected={t === tab} class={t === tab ? 'on' : ''} data-tab={t.key} onClick={() => setChosen(t.key)}>
              {t.label}
            </button>
          ))}
        </div>
        {tab.key === 'source' && (
          <BondPicker list={sources.map((b) => ({ id: b.bondId, name: b.name }))} value={current.bondId} pick={pick} />
        )}
      </div>
      {tab.key === 'source' ? <Sources key={current.bondId} bond={current} review={review} /> : <Team review={review} />}
    </section>
  );
}

type SourceBond = NonNullable<MatchReview['covenantAttribution']>['bonds'][number];
function Sources({ bond, review }: { bond: SourceBond; review: MatchReview }) {
  // 断线重连或中途开始记录之前叠的层，查不到来源。
  const unknown = bond.total - bond.sources.reduce((n, s) => n + s.stacks, 0);
  const most = Math.max(unknown, ...bond.sources.map((s) => s.stacks));
  const boss = review.rounds.filter((r) => r.isBoss).at(-1)?.summary.bossEnemyId;
  return (
    <div class="sources">
      <div class="src-total">
        <img src={bondUrl(bond.bondId)} alt="" />
        <span>{bond.name}</span>
        <b>
          <Count v={bond.total} ms={800} text={(v) => String(Math.round(v))} />
        </b>
      </div>
      <div class="src-list">
        {bond.sources.map((s, i) => (
          <div class="src" style={{ '--i': i }}>
            <span class={'src-face is-' + s.kind}>
              <Icon
                name={s.name}
                src={s.av ? avatarUrl(s.av) : s.kind === 'boss' ? (boss ? enemyUrl(boss) : undefined) : s.kind === 'item' ? equipUrl(s.name) : undefined}
                size={0}
              />
            </span>
            <span class="src-name" title={s.note}>
              {s.name}
            </span>
            <span class="src-bar">
              <i style={{ width: (100 * s.stacks) / most + '%' }} />
            </span>
            <b>{s.stacks}</b>
            <em>{percent(s.stacks / bond.total)}</em>
          </div>
        ))}
        {unknown > 0 && (
          <div class="src is-unknown" style={{ '--i': bond.sources.length }}>
            <span class="src-face">?</span>
            <span class="src-name">未记录来源</span>
            <span class="src-bar">
              <i style={{ width: (100 * unknown) / most + '%' }} />
            </span>
            <b>{unknown}</b>
            <em>{percent(unknown / bond.total)}</em>
          </div>
        )}
      </div>
    </div>
  );
}

function Team({ review }: { review: MatchReview }) {
  const bosses = review.rounds
    .filter((r) => r.isBoss)
    .map((r) => {
      const players = review.damage.find((d) => d.round === r.round)?.players ?? [];
      return { round: r.round, name: r.summary.bossName ?? '首领', icon: r.summary.bossEnemyId, players, most: Math.max(1, ...players.map((p) => p.damage ?? 0)) };
    });
  const quiet = review.assistSummary.rounds === 0;
  return (
    <div class="team" style={{ '--b': bosses.length }}>
      <div class="tm-row is-head">
        <span />
        <span>
          <Glyph kind="leak" />
          漏怪
        </span>
        <span>
          <Glyph kind="cover" />
          兜怪
        </span>
        {bosses.map((b) => (
          <span title={b.name}>
            <span class="mini-face">
              <Icon name={b.name} src={b.icon ? enemyUrl(b.icon) : undefined} size={0} />
            </span>
            R{b.round} 伤害
          </span>
        ))}
      </div>
      {review.teamProfiles.map((t, i) => {
        const id = t.profile?.initialBandId ?? '';
        const name = bandName[id] ?? '';
        const assist = review.assistSummary.bySeat.find((s) => s.seat === t.seat);
        return (
          <div class={'tm-row' + (t.isMe ? ' is-me' : '')} style={{ '--i': i }}>
            <span class="tm-who">
              {id ? <Strategy name={bandName[id] ? name : id} size={44} /> : <span class="tm-none" />}
              <span>
                <b>{name || '未知策略'}</b>
                <small>{t.isMe ? '我' : t.seat + ' 号位'}</small>
              </span>
            </span>
            <b class={'tm-n' + (assist?.leakedIntoAssist ? ' is-leak' : '')}>{assist?.leakedIntoAssist ?? (quiet ? 0 : '—')}</b>
            <b class={'tm-n' + (assist?.caughtForTeam ? ' is-cover' : '')}>{assist?.caughtForTeam ?? (quiet ? 0 : '—')}</b>
            {bosses.map((b) => {
              const p = b.players.find((x) => x.seat === t.seat);
              const [num, unit] = p?.damage != null ? short(p.damage) : ['—', ''];
              // 里程碑和榜单只能给出下限。
              const least = p?.damage != null && (p.source === 'milestone' || p.source === 'ranking');
              return (
                <span class="tm-dmg" title={p?.damage != null ? Math.round(p.damage).toLocaleString() : undefined}>
                  <b>
                    {least && <i>≥</i>}
                    {num}
                    <small>{unit}</small>
                  </b>
                  <span class="tm-bar">
                    <i class={least ? 'least' : ''} style={{ width: (100 * (p?.damage ?? 0)) / b.most + '%' }} />
                  </span>
                </span>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}
