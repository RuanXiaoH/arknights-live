import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { MatchReview } from '@engine/review';
import type { TerrainBundle } from '../types';
import { MatchConfig, Squad } from './Squad';
import { RoundNumbers, RoundEvents, Shop, SpareItems } from './RoundInfo';
import { BoardView } from '../components/BoardView';
import { damageText, layerValue, resultText, roundsOf, type Match, type Round } from './model';
import { axis, BondIcon, Finance, growth, Piece, Plot, Strategy, tooltip } from './Visuals';

function VideoFrame({ file, ms }: { file: string; ms: number }) {
  const [result, setResult] = useState<{ dataUrl: string; errorMs: number | null }>();
  const [state, setState] = useState('');
  async function extract() {
    setState('正在提取…');
    try {
      setResult(await window.api!.careerFrame(file, ms));
      setState('');
    } catch {
      setState('提取失败，请检查同期录像与 FFmpeg');
    }
  }
  return (
    <div class="rr-group">
      <b>同期实机画面</b>
      {result ? (
        <>
          <img style={{ width: '100%' }} src={result.dataUrl} />
          <small>
            {result.errorMs == null ? '无时间索引，位置为估算' : '与目标时间偏差 ' + result.errorMs + ' ms'}
          </small>
        </>
      ) : (
        <button class="btn-ghost" disabled={state === '正在提取…'} onClick={extract}>
          {state === '正在提取…' ? state : '查看实机帧'}
        </button>
      )}
      {state && state !== '正在提取…' && <small>{state}</small>}
    </div>
  );
}
function Formation({ r, review }: { r: Round; review?: MatchReview }) {
  const [terrain, setTerrain] = useState<TerrainBundle | null>(null);
  const [seat, setSeat] = useState<number | null>(null),
    [team, setTeam] = useState(false);
  const map = r.state?.mapId,
    stage = (r.source?.isBoss ?? r.number >= 14) ? 'boss' : 'initial';
  useEffect(() => {
    let current = true;
    setTerrain(null);
    if (map)
      void window.api
        ?.terrainMap(map, stage)
        .then((raw) => {
          const t = raw as TerrainBundle | null;
          if (current && t?.image?.w && t.cells?.length) setTerrain(t);
        })
        .catch(() => {});
    return () => {
      current = false;
    };
  }, [map, stage]);
  return (
    <div class="rr-left">
      <div class="rr-group">
        <b>
          {r.state && r.state.phase !== 'battle' ? '近似阵容' : '开战阵容'} ·{' '}
          {r.state ? (terrain ? '地图还原' : '网格还原') : '演示站位'}
        </b>
        {r.state ? (
          <BoardView
            state={r.state}
            terrainBundle={terrain}
            assetsBase={window.api!.assetsBase}
            routeData={null}
            hoveredEnemy={null}
            selectedSeat={seat}
            onSelectSeat={setSeat}
            teamOverview={team}
            onToggleTeamOverview={() => setTeam(!team)}
          />
        ) : (
          <div class="demo-board">
            {r.board.map((u) => (
              <div style={{ gridColumn: u.x! + 1, gridRow: u.y! + 1 }}>
                <Piece unit={u} size={42} />
              </div>
            ))}
          </div>
        )}
      </div>
      {!!r.bench.length && (
        <div class="rr-group">
          <b>本方备战席</b>
          <div class="squad-operators">
            {r.bench.map((u) => (
              <Piece unit={u} size={34} />
            ))}
          </div>
        </div>
      )}
      <SpareItems r={r} />
      {review &&
        (review.meta.videoFile && r.ms != null ? (
          <VideoFrame key={r.number} file={review.meta.file} ms={r.ms} />
        ) : (
          <small class="rr-empty">未关联同期视频，可使用棋盘回放</small>
        ))}
    </div>
  );
}
function Rounds({
  list,
  coop,
  replay,
  review,
}: {
  review?: MatchReview;
  list: Round[];
  coop: boolean;
  replay: (ms: number) => void;
}) {
  const [selected, setSelected] = useState(0),
    [financial, setFinancial] = useState(0);
  const r = list.find((s) => s.number === selected) ?? list[list.length - 1];
  const detail = useRef<HTMLElement>(null);
  const bonds = [...new Set(list.flatMap((row) => row.bonds.filter((b) => b.stack != null).map((b) => b.name)))];
  const [choice, setChoice] = useState('');
  const [peak, setPeak] = useState(false);
  const name = choice || list[list.length - 1].bonds.find((b) => b.stack != null)?.name || bonds[0];
  function pick(number: number, scroll = false) {
    setSelected(number);
    setFinancial(number);
    if (scroll) detail.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }
  function step(event: KeyboardEvent, index: number) {
    const target =
      event.key === 'ArrowRight'
        ? index + 1
        : event.key === 'ArrowLeft'
          ? index - 1
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? list.length - 1
              : -1;
    if (!list[target]) return;
    event.preventDefault();
    pick(list[target].number);
    detail.current?.querySelectorAll<HTMLButtonElement>('.round-chip')[target]?.focus();
  }
  const option = useMemo(
    () => ({
      tooltip,
      grid: { left: 40, right: 42, top: 32, bottom: 30 },
      xAxis: {
        type: 'category',
        data: list.map((row) => 'R' + row.number),
        axisLabel: { color: '#a9aeb5', interval: 0 },
      },
      yAxis: [axis, { ...axis, splitLine: { show: false } }],
      series: [
        ...(list.some((s) => s.leaks != null)
          ? [
              {
                type: 'bar',
                name: '漏怪',
                color: '#f0524f',
                barMaxWidth: 20,
                data: list.map((s) => s.leaks ?? null),
              },
            ]
          : []),
        ...(coop && list.some((s) => s.cover != null)
          ? [
              {
                type: 'bar',
                name: '兜怪',
                color: '#2ec5d3',
                barMaxWidth: 20,
                data: list.map((s) => s.cover ?? null),
              },
            ]
          : []),
        {
          ...growth,
          yAxisIndex: 1,
          name: (name || '盟约') + (peak ? ' · 回合峰值' : ' · 开战层数'),
          data: list.map((s) => layerValue(s, name, peak)),
          symbolSize: (_: unknown, p: { dataIndex: number }) => (list[p.dataIndex].number === r.number ? 12 : 6),
        },
      ],
    }),
    [list, name, r, coop, peak],
  );
  return (
    <>
      <section id="networkTrends" class="section">
        <div class="section-title-main">
          <h2>逐回合走势</h2>
          <span class="tag ok">
            {r.state ? '本地记录' : '演示'} · {list.length} 回合
          </span>
          <span class="section-rule" />
        </div>
        <div class="trend-grid">
          <div class="card trend-wide timeline-card">
            <div class="card-head">
              <h3>盟约成长</h3>
              <div class="legend-inline">
                {list.some((s) => s.leaks != null) && (
                  <span>
                    <i style={{ background: 'var(--leak)' }} />
                    漏怪
                  </span>
                )}
                {list.some((s) => s.cover != null) && (
                  <span>
                    <i style={{ background: 'var(--cover)' }} />
                    兜怪
                  </span>
                )}
                <span>
                  <i style={{ background: 'var(--accent)' }} />
                  {peak ? '回合峰值' : '开战层数'}
                </span>
              </div>
              {r.source && !!bonds.length && (
                <div class="segmented layer-mode">
                  <button aria-pressed={!peak} class={!peak ? 'active' : ''} onClick={() => setPeak(false)}>
                    开战
                  </button>
                  <button data-peak aria-pressed={peak} class={peak ? 'active' : ''} onClick={() => setPeak(true)}>
                    峰值
                  </button>
                </div>
              )}
              <select
                class="gf-select"
                aria-label="查看盟约成长"
                disabled={!bonds.length}
                value={name}
                onChange={(e) => setChoice(e.currentTarget.value)}
              >
                {!bonds.length && <option>暂无层数记录</option>}
                {bonds.map((n) => (
                  <option>{n}</option>
                ))}
              </select>
            </div>
            {r.source && !!bonds.length && (
              <div class="layer-readout">
                <span>
                  R{r.number} · {name}
                </span>
                <span>
                  开战 <b>{layerValue(r, name, false) ?? '—'}</b>
                </span>
                <span>
                  回合峰值 <b>{layerValue(r, name, true) ?? '—'}</b>
                </span>
                <span>本地记录未提供整局结算层数</span>
              </div>
            )}
            <Plot option={option} count={list.length} pick={(i) => pick(list[i].number, true)} />
          </div>
          {list.some((x) => x.expenses || x.source?.finance) && (
            <Finance rows={list} number={financial} select={(n) => (n ? pick(n) : setFinancial(0))} />
          )}
        </div>
      </section>
      <section ref={detail} class="section" id="networkRounds">
        <div class="section-title-main">
          <h2>回合细节复盘</h2>
          <div class="legend-inline">
            {list.some((row) => row.source?.changes.termUp) && (
              <span>
                <i style={{ background: 'var(--tier)' }} />
                升本
              </span>
            )}
            {list.some((row) => row.leaks) && (
              <span>
                <i style={{ background: 'var(--leak)' }} />
                漏怪
              </span>
            )}
            {list.some((row) => row.cover) && (
              <span>
                <i style={{ background: 'var(--cover)' }} />
                兜怪
              </span>
            )}
          </div>
          <span class="section-rule" />
        </div>
        <div class="card rr-card">
          <div class="round-strip-wrap">
            <div class="round-strip rr-strip" style={{ '--rounds': list.length }}>
              {list.map((s, i) => (
                <button
                  class={'round-chip ' + (r === s ? 'active' : '')}
                  data-round={s.number}
                  aria-label={'第 ' + s.number + ' 回合'}
                  title={[
                    'R' + s.number,
                    s.source?.changes.termUp && '升至 ' + s.tier + ' 本',
                    s.leaks ? '漏怪 ' + s.leaks : '',
                    s.cover ? '兜怪 ' + s.cover : '',
                    s.source?.summary.bossName,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                  aria-pressed={r === s}
                  onKeyDown={(e) => step(e, i)}
                  onClick={() => pick(s.number)}
                >
                  <span class="rc-num">{s.number}</span>
                  <span class="rc-marks">
                    {s.source?.changes.termUp && <i class="m-tier" />}
                    {!!s.leaks && <i style={{ background: 'var(--leak)' }} />}
                    {!!s.cover && <i style={{ background: 'var(--cover)' }} />}
                  </span>
                </button>
              ))}
            </div>
          </div>
          <div class="rr-head">
            <h3>第 {r.number} 回合</h3>
            <span class="tag">
              上场 {r.board.length} · 精锐 {r.board.filter((u) => u.elite).length}
            </span>
            {r.source?.isBoss && <span class="tag ok">{r.source.summary.bossName || '首领战'}</span>}
            {r.source?.changes.decisions.map((d) => <span class="tag ok">{d.pick}</span>)}
            {r.ms != null && (
              <button class="btn-accent" data-round-replay onClick={() => replay(r.ms!)}>
                从本回合回放
              </button>
            )}
          </div>
          <div class="rr-body">
            <Formation r={r} review={review} />
            <div class="rr-right">
              <b>{r.state && r.state.phase !== 'battle' ? '本方盟约 · 近似快照' : '本方开战盟约'}</b>
              <div class="rr-bonds">
                {!r.bonds.length && <span class="rr-empty">没有已激活的盟约记录</span>}
                {r.bonds.map((b) => (
                  <span class="rr-bond">
                    <BondIcon bond={b} size={24} />
                    <small>{b.name}</small>
                  </span>
                ))}
              </div>
              <RoundNumbers r={r} />
              <Shop r={r} />
              <RoundEvents r={r} />
              {!!r.notes.length && (
                <>
                  <b>阵容与装备变化</b>
                  <div class="rr-chips">
                    {r.notes.map((n) => (
                      <span class="rr-chip">{n}</span>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
interface Props {
  match: Match;
  review?: MatchReview;
  replay: (ms: number) => void;
  guide: () => void;
  dev: boolean;
  error: string;
}
export function Detail({ match: m, review, replay, guide, dev, error }: Props) {
  const list = useMemo(() => m.demo ?? (review ? roundsOf(review) : []), [review, m.demo]);
  const last = list.at(-1);
  const strategy = review?.strategy;
  const transition = strategy?.switched.length
    ? [...strategy.switched.map((s) => s.band), strategy.band].join(' → ')
    : m.strategy;
  const stats = [
    ['漏怪', m.leaks, 'leak'],
    ...(m.mode === '联机' ? [['兜怪', m.cover, 'cover']] : []),
    ['整局消费 · G', m.spent, 'gold'],
    ['最终商店等级', last?.tier, 'tier'],
    ['R14 Boss 伤害', damageText(m.boss14), 'accent'],
    ['R15 Boss 伤害', damageText(m.boss15), 'accent'],
  ];
  return (
    <div class="detail-view">
      <header class={'hero ' + m.result}>
        <div class="hero-watermark">R{m.max || '—'}</div>
        <div class="hero-top">
          <div class="hero-result">
            <div class="result-text">{m.interrupted ? '中断保存' : resultText[m.result]}</div>
            <div class="result-round">
              {m.max ? (
                <>
                  第 <b>{m.max}</b> 回合
                </>
              ) : (
                '回合未知'
              )}
            </div>
          </div>
          <Strategy name={m.strategy} size={48} />
          <div class="hero-info">
            <h1 title={transition}>{transition}</h1>
            <div class="hero-meta">
              {[
                m.mode,
                m.difficulty,
                review?.meta.mapCode,
                m.date,
                ...(review?.meta.durationMs
                  ? [
                      Math.floor(review.meta.durationMs / 60000) +
                        ' 分 ' +
                        Math.floor((review.meta.durationMs / 1000) % 60) +
                        ' 秒',
                    ]
                  : []),
                ...(m.official
                  ? [m.official.legacy ? '旧版概要' : '森空岛结算']
                  : review && m.result === 'win'
                    ? ['引擎推断']
                    : []),
              ]
                .filter(Boolean)
                .map((t) => (
                  <span>{t}</span>
                ))}
            </div>
          </div>
          <div class="hero-tags">
            {!m.file && m.official ? (
              <span class="tag">仅结算概要</span>
            ) : m.demo ? (
              <span class="tag tag-warn">演示数据</span>
            ) : (
              <>
                {dev && (
                  <button class="btn-ghost" onClick={guide}>
                    制作攻略
                  </button>
                )}
                <button class="btn-accent" data-replay onClick={() => replay(0)}>
                  查看回放
                </button>
              </>
            )}
          </div>
        </div>
        <div class="hero-stats" style={{ gridTemplateColumns: 'repeat(' + stats.length + ',minmax(0,1fr))' }}>
          {stats.map(([label, v, color]) => (
            <div class={'stat ' + (v == null || v === '—' ? 'dim' : '')}>
              <div class="stat-label">
                <i style={{ background: 'var(--' + color + ')' }} />
                {label}
              </div>
              <div class="stat-value">{v ?? '—'}</div>
            </div>
          ))}
        </div>
      </header>
      {error && <p class="tag tag-warn">{error}</p>}
      {m.official && (
        <section class="card official-card">
          <div class="card-head">
            <h2>{m.official.legacy ? '旧版档案' : '森空岛'} · 结算</h2>
            <span class="tag">
              {m.official.strategyName} · {m.official.difficultyLabel}
            </span>
            <span>消费 {m.official.coinCost ?? '—'} G</span>
          </div>
          <div class="rr-bonds">
            {m.official.bonds.map((b) => (
              <span class="rr-bond">
                <BondIcon bond={{ id: b.id, stack: b.layer, name: b.name }} />
                <small>{b.name}</small>
              </span>
            ))}
          </div>
          <p>
            {m.file
              ? '已按时间、模式与回合关联。下方成长图仅包含本地抓包数据。'
              : '未匹配到唯一的本地对局文件，仅提供结算概要。'}
          </p>
          {review && (
            <p>
              本地推断 · {review.meta.cleared ? '通关' : review.meta.finalHp === 0 ? '失败' : '未判定'} ·
              开战值与结算层数可能不同
            </p>
          )}
        </section>
      )}
      {review && <MatchConfig review={review} />}
      <Squad match={m} review={review} list={list} />
      {list.length ? (
        <Rounds review={review} list={list} coop={m.mode === '联机'} replay={replay} />
      ) : (
        m.file && !error && <p>{review ? '没有逐回合数据' : '正在读取回合…'}</p>
      )}
    </div>
  );
}
