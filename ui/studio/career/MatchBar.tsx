import { useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { MatchReview } from '@engine/review';
import { BanOpCard, bannedMembers, hasPagerShop3Access } from '@shared/BanPoolWidgets';
import { resultText, roundSpans, type Match } from './model';
import { Rail } from './Rail';
import { avatarUrl, bondUrl, equipUrl, Icon, Strategy } from './Visuals';

interface BarProps {
  /** 没有对局时是实时画面。 */
  match?: Match;
  review?: MatchReview;
  board: boolean;
  dev: boolean;
  onReview: () => void;
  onBoard: () => void;
  guide: () => void;
}
/** 单局页的顶栏，复盘分析与棋盘回放共用。 */
export function MatchBar({ match: m, review, board, dev, onReview, onBoard, guide }: BarProps) {
  if (!m)
    return (
      <header class="match-bar">
        <b class="mb-title">实时画面</b>
        <button class="btn-ghost mb-end" data-board-back onClick={onReview}>
          返回复盘
        </button>
      </header>
    );
  const gaps = roundSpans(m.missing ?? []);
  const [title, titleTip] = strategyTitle(m, review);
  const max = m.max || review?.rounds.at(-1)?.round || 0;
  return (
    <header class={'match-bar ' + m.result}>
      <Strategy name={m.strategy} size={38} />
      <h1 class="mb-title" title={titleTip}>
        {title}
      </h1>
      <div class="mb-result">
        <b>{m.interrupted ? '中断' : resultText[m.result]}</b>
        <span>R{max}</span>
      </div>
      {m.bonds.length > 0 && (
        <Rail key={m.id} class="mb-covs" label="最终盟约" wheel>
          {m.bonds.map((b) => (
            <span class="mb-cov" title={b.name}>
              <Icon name={b.name} src={bondUrl(b.id)} size={30} />
              <span>
                {!!b.stack && <b>{b.stack}</b>}
                <small>{b.name}</small>
              </span>
            </span>
          ))}
        </Rail>
      )}
      <div class="mb-end">
        {m.missing && (
          <span class="tag tag-warn" title={'没有录到 ' + gaps}>
            记录不全
          </span>
        )}
        {m.demo && <span class="tag tag-warn">演示数据</span>}
        {!m.file && m.official && <span class="tag">仅结算概要</span>}
        {review && <BanButton key={m.id} review={review} />}
        {m.file && !m.demo && (
          <>
            {dev && (
              <button class="mb-btn" data-guide onClick={guide}>
                制作攻略
              </button>
            )}
            <nav class={'view-tabs' + (board ? ' at-board' : '')}>
              <button type="button" aria-pressed={!board} class={board ? '' : 'active'} onClick={onReview}>
                复盘分析
              </button>
              <button type="button" data-replay aria-pressed={board} class={board ? 'active' : ''} onClick={onBoard}>
                棋盘回放
              </button>
            </nav>
          </>
        )}
      </div>
    </header>
  );
}

/** 顶栏标题与悬停说明。「追随者们」每回合随机抽指令，标题只写策略名，悬停列出逐回合的指令。 */
function strategyTitle(m: Match, review?: MatchReview): [string, string] {
  const s = review?.strategy;
  if (s?.initialBandId !== 'band_random' && m.official?.strategyId !== 'band_random') {
    const text = s?.switched.length ? [...s.switched.map((x) => x.band), s.band].join(' → ') : m.strategy;
    return [text, text];
  }
  const drawn = s?.roundCommands?.length
    ? s.roundCommands
    : (review?.rounds ?? [])
        .map((r) => ({ round: r.round, id: r.preBattleState.command?.id, band: r.summary.commandBand, name: r.summary.commandName }))
        .filter((c) => c.id !== 'aceffect_band_72' && (c.band || c.name));
  return [m.strategy, drawn.length ? `${m.strategy}：${drawn.map((c) => `R${c.round} ${c.band || c.name}`).join(' → ')}` : m.strategy];
}

function BanButton({ review }: { review: MatchReview }) {
  const [open, setOpen] = useState(false);
  if (!review.finalState.banPool?.bonds.length) return null;
  return (
    <>
      <button class="mb-btn is-ban" data-ban aria-expanded={open} aria-haspopup="dialog" onClick={() => setOpen(true)}>
        Ban 位
        <svg viewBox="0 0 12 12" aria-hidden="true">
          <path d="m2.5 4.5 3.5 3.5 3.5-3.5" />
        </svg>
      </button>
      {open && <BanPanel review={review} onClose={() => setOpen(false)} />}
    </>
  );
}

type Pool = NonNullable<MatchReview['finalState']['banPool']>;
/**
 * 每个被 Ban 盟约一行：可用的在前，被 Ban 的变灰跟在后面。
 * 用原生模态窗口：打开时下面的界面点不到，点外面或按 Esc 只会关掉它。
 */
function BanPanel({ review, onClose }: { review: MatchReview; onClose: () => void }) {
  const host = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const el = host.current!;
    el.style.top = el.closest('.match-bar')!.getBoundingClientRect().bottom + 8 + 'px';
    el.showModal();
  }, []);
  const outside = (e: MouseEvent) => {
    const el = host.current!;
    const box = el.getBoundingClientRect();
    const inside = e.clientX >= box.left && e.clientX <= box.right && e.clientY >= box.top && e.clientY <= box.bottom;
    if (e.target !== el || inside) return;
    el.close();
    // 焦点会回到按钮上，用鼠标关时不留焦点框。
    (document.activeElement as HTMLElement | null)?.blur();
  };
  const pool = review.finalState.banPool as Pool;
  const [option, setOption] = useState(0);
  const sets = pool.options?.length > 1 ? pool.options : [{ index: 0, label: '', ...pool }];
  const set = sets[option] ?? sets[0];
  const rows = useMemo(
    () =>
      set.bonds
        .map((b) => ({ bond: b, left: b.survivors, out: bannedMembers(b, review.banMembers) }))
        .sort((a, b) => Number(!a.left.length) - Number(!b.left.length)),
    [set, review],
  );
  const unique = (key: 'left' | 'out') => new Set(rows.flatMap((r) => r[key].map((u) => u.name))).size;
  const groups = [
    { name: '核心盟约', rows: rows.filter((r) => r.bond.isCore) },
    { name: '特质盟约', rows: rows.filter((r) => !r.bond.isCore) },
  ].filter((g) => g.rows.length);
  const pagerFrom = review.rounds.some((r) => hasPagerShop3Access(r.preBattleState)) ? 3 : 4;
  const combos = [
    { item: '简易通讯机', name: '电话机', list: set.phoneCombos ?? [] },
    {
      item: '寻呼模块',
      name: '寻呼模块',
      list: (set.pagerCombos ?? [])
        .map((c) => ({ ...c, shops: c.shops.filter((s) => s >= pagerFrom) }))
        .filter((c) => c.shops.length)
        .map((c) => ({ ...c, minShop: c.shops[0], maxShop: c.shops[c.shops.length - 1] })),
    },
  ].filter((c) => c.list.length);
  const assets = window.api?.assetsBase ?? '';
  return (
    <dialog
      ref={host}
      class="ban-panel"
      aria-label="Ban 位"
      tabIndex={-1}
      onClick={outside}
      onClose={onClose}
      onKeyDown={(e) => e.stopPropagation()}
      style={{
        '--n': groups.reduce((n, g) => n + Math.max(...g.rows.map((r) => r.left.length + r.out.length)), 0),
        '--rows': Math.max(...groups.map((g) => g.rows.length)),
        '--combos': combos.reduce((n, c) => n + Math.ceil(c.list.length / 7), 0),
      }}
    >
      <div class="ban-main">
        {groups.map((g, i) => (
          <section key={g.name}>
            <div class="ban-head">
              <h2>{g.name}</h2>
              {i === groups.length - 1 && (
                <div class="ban-key">
                  <span>
                    可用<b>{unique('left')}</b>
                  </span>
                  <span class="out">
                    被 Ban<b>{unique('out')}</b>
                  </span>
                  {sets.length > 1 && (
                    <div class="pills">
                      {sets.map((s, n) => (
                        <button class={s === set ? 'on' : ''} aria-pressed={s === set} onClick={() => setOption(n)}>
                          {s.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
            {g.rows.map((r) => (
              <div key={r.bond.id} class={'ban-row' + (r.left.length ? '' : ' none')}>
                <div class="ban-cov">
                  <Icon name={r.bond.name} src={bondUrl(r.bond.id)} size={20} />
                  <span>{r.bond.name}</span>
                  <small>
                    <b>{r.left.length}</b>/{r.left.length + r.out.length}
                  </small>
                </div>
                <div class="ban-ops">
                  {r.left.map((u) => (
                    <BanOpCard key={u.name} op={u} assetsBase={assets} size="lg" />
                  ))}
                  {r.out.map((u) => (
                    <BanOpCard key={u.name} op={u} assetsBase={assets} size="lg" banned />
                  ))}
                </div>
              </div>
            ))}
          </section>
        ))}
      </div>
      {combos.length > 0 && (
        <aside class="ban-combos">
          {combos.map((c) => (
            <section key={c.item}>
              <h2>
                <Icon name={c.item} src={equipUrl(c.item)} size={24} />
                {c.name}
              </h2>
              <div>
                {c.list.map((x) => (
                  <div class="ban-combo" title={x.carrier + ' → ' + x.target}>
                    <b>{x.minShop === x.maxShop ? x.minShop : x.minShop + '-' + x.maxShop} 本</b>
                    <Icon name={x.carrier} src={avatarUrl(x.carrierAv)} size={28} />
                    <span>{x.carrier}</span>
                    <svg viewBox="0 0 12 12" aria-hidden="true">
                      <path d="M3 6h6M6.5 3.5 9 6 6.5 8.5" />
                    </svg>
                    <Icon name={x.target} src={avatarUrl(x.targetAv)} size={28} />
                    <span>{x.target}</span>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </aside>
      )}
    </dialog>
  );
}
