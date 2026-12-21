import { memo } from 'preact/compat';
import { useMemo, useState } from 'preact/hooks';
import { damageText, rate, sum, type Match } from './model';
import { axis, bondUrl, growth, Icon, Plot, Strategy, tooltip } from './Visuals';

const keys = ['spent', 'leaks', 'cover', 'boss14', 'boss15', 'refresh'] as const;
const captions = ['场均消费', '场均漏怪', '场均兜怪', 'R14 Boss 场均伤害', 'R15 Boss 场均伤害', '场均刷新'];
function metrics(rows: Match[]) {
  return keys.map((key) => {
    const ns = rows.map((m) => m[key]).filter((x): x is number => x != null);
    const avg = ns.length ? sum(ns) / ns.length : null;
    return {
      n: ns.length,
      avg,
      text:
        avg == null
          ? '—'
          : key === 'spent'
            ? Math.round(avg) + 'G'
            : key.startsWith('boss')
              ? damageText(avg)
              : String(+avg.toFixed(1)),
    };
  });
}
function Title({ text }: { text: string }) {
  return (
    <div class="section-title">
      <div class="section-title-main">
        <h2>{text}</h2>
        <span class="section-rule" />
      </div>
    </div>
  );
}
function Rankings({ rows, filter }: { rows: Match[]; filter: (name: string) => void }) {
  const [sort, setSort] = useState(1),
    [dir, setDir] = useState(-1),
    [expand, setExpand] = useState(false),
    [moreBonds, setMoreBonds] = useState(false),
    [moreGroups, setMoreGroups] = useState(false),
    [bondSort, setBondSort] = useState('count'),
    [unitSort, setUnitSort] = useState('count');
  const groups = [...new Set(rows.map((r) => r.strategy))]
    .map((name) => {
      const list = rows.filter((r) => r.strategy === name),
        wr = rate(list),
        stats = metrics(list);
      return {
        name,
        wr,
        stats,
        count: list.length,
        values: [name, list.length, wr.value, ...stats.map((m) => m.avg)],
      };
    })
    .sort((a, b) => {
      const x = a.values[sort],
        y = b.values[sort];
      if (x == null || y == null) return Number(x == null) - Number(y == null);
      return dir * (typeof x === 'string' ? x.localeCompare(String(y), 'zh-CN') : x - Number(y));
    });
  const bonds = [...new Map(rows.flatMap((m) => m.bonds).map((b) => [b.id, b])).values()]
    .map((b) => {
      const stacks = rows.flatMap((m) =>
        m.bonds.filter((x) => x.id === b.id && x.stack != null).map((x) => x.stack!),
      );
      const matches = rows.filter((m) => m.bonds.some((x) => x.id === b.id));
      return { ...b, stacks, count: matches.length, wr: rate(matches) };
    })
    .sort((a, b) =>
      bondSort === 'peak'
        ? Math.max(-1, ...b.stacks) - Math.max(-1, ...a.stacks)
        : bondSort === 'rate'
          ? (b.wr.value ?? -1) - (a.wr.value ?? -1)
          : b.count - a.count,
    );
  const units = [...new Map(rows.flatMap((m) => m.units).map((u) => [u.av, u])).values()]
    .map((u) => {
      const list = rows.filter((m) => m.units.some((x) => x.av === u.av));
      return { ...u, wr: rate(list), count: list.length };
    })
    .sort((a, b) => (unitSort === 'rate' ? (b.wr.value ?? -1) - (a.wr.value ?? -1) : b.count - a.count));
  return (
    <div class="overview-lower-slot">
      <section class="section">
        <Title text="策略表现" />
        <div class="card">
          <div class="strat-table-wrap">
            <table class="strat-table">
              <thead>
                <tr>
                  {['策略', '场次', '胜率', '均消费', '均漏怪', '均兜怪', 'R14 伤害', 'R15 伤害', '均刷新'].map(
                    (s, i) => (
                      <th
                        class={sort === i ? 'sort-active' : ''}
                        data-sort-key={i}
                        onClick={() => {
                          setSort(i);
                          setDir(sort === i ? -dir : i ? -1 : 1);
                        }}
                      >
                        {s}
                        {sort === i && (dir === 1 ? ' ▲' : ' ▼')}
                      </th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody>
                {groups.slice(0, moreGroups ? undefined : 10).map((g) => (
                  <tr data-select-strategy={g.name} onClick={() => filter(g.name)}>
                    <td>
                      <div class="strat-cell">
                        <Strategy name={g.name} />
                        <span class="strat-name">{g.name}</span>
                      </div>
                    </td>
                    <td>
                      <b>{g.count}</b>
                      <span class="strat-wl">
                        {g.wr.wins}胜 {g.wr.losses}负
                      </span>
                    </td>
                    <td>
                      <div class="strat-rate-cell">
                        <span class="strat-rate-num" style={{ color: g.wr.color }}>
                          {g.wr.text}
                        </span>
                        <div class="strat-rate-track">
                          <div class="strat-rate-fill" style={{ width: g.wr.text, background: g.wr.color }} />
                        </div>
                      </div>
                    </td>
                    {g.stats.map((s) => (
                      <td title={'有效样本 ' + s.n + ' 局'}>{s.text}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {groups.length > 10 && (
            <button class="fold-btn" onClick={() => setMoreGroups(!moreGroups)}>
              {moreGroups ? '收起' : '展开其余 ' + (groups.length - 10) + ' 项'}
            </button>
          )}
        </div>
      </section>
      {!!bonds.length && (
        <section class="section">
          <div class="rank-head">
            <Title text="盟约表现" />
            <select class="gf-select" value={bondSort} onChange={(e) => setBondSort(e.currentTarget.value)}>
              <option value="count">出场次数</option>
              <option value="rate">胜率</option>
              <option value="peak">最高层数</option>
            </select>
          </div>
          <div class="card">
            <div class="cov-grid">
              {bonds.slice(0, moreBonds ? undefined : 12).map((b) => (
                <div class="cov-tile">
                  <Icon name={b.name} src={bondUrl(b.id)} size={36} />
                  <div class="cov-tile-info">
                    <div class="cov-tile-head">
                      <span class="cov-tile-name">{b.name}</span>
                      <span class="cov-tile-cnt">
                        {b.count} 局 · {b.wr.text}
                      </span>
                    </div>
                    <div class="cov-tile-meta">
                      出场 {Math.round((100 * b.count) / rows.length)}%{' '}
                      {b.stacks.length > 0 && (
                        <>
                          {' '}
                          · 均 {Math.round(sum(b.stacks) / b.stacks.length)} · 最高 {Math.max(...b.stacks)}
                        </>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
            {bonds.length > 12 && (
              <button class="fold-btn" onClick={() => setMoreBonds(!moreBonds)}>
                {moreBonds ? '收起' : '展开其余 ' + (bonds.length - 12) + ' 项'}
              </button>
            )}
          </div>
        </section>
      )}
      {!!units.length && (
        <section class="section">
          <div class="rank-head">
            <Title text="干员表现" />
            <select class="gf-select" value={unitSort} onChange={(e) => setUnitSort(e.currentTarget.value)}>
              <option value="count">出场次数</option>
              <option value="rate">胜率</option>
            </select>
          </div>
          <div class="card">
            <div class="op-wr-list">
              {units.slice(0, expand ? undefined : 10).map((u) => (
                <div
                  class="op-wr-row"
                  title={u.wr.wins + ' 胜 ' + u.wr.losses + ' 负' + (u.count < 3 ? ' · 样本少' : '')}
                >
                  <Icon
                    name={u.name}
                    src={window.api?.assetsBase + '/operator-avatars/' + encodeURIComponent(u.av) + '.png'}
                    size={30}
                  />
                  <span class="op-wr-name">{u.name}</span>
                  <div class="op-wr-track">
                    <div class="op-wr-fill" style={{ width: u.wr.text, background: u.wr.color }} />
                  </div>
                  <span class="op-wr-stat">
                    {u.wr.text} · {u.count} 场
                  </span>
                </div>
              ))}
            </div>
            {units.length > 10 && (
              <button class="fold-btn" onClick={() => setExpand(!expand)}>
                {expand ? '收起' : '展开其余 ' + (units.length - 10) + ' 项'}
              </button>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
export const Overview = memo(function Overview({
  rows,
  cloud,
  mixed,
  legacy,
  open,
  filter,
}: {
  rows: Match[];
  cloud: import('../../../src/main/skland').SklandGarrisonSummary | null;
  mixed: boolean;
  legacy: boolean;
  open: (id: string) => void;
  filter: (s: string) => void;
}) {
  const [chosen, setChosen] = useState('');
  const wr = rate(rows),
    demo = !!rows[0].demo;
  const options = [...new Set(rows.flatMap((m) => m.bonds.filter((b) => b.stack != null).map((b) => b.name)))];
  const choice = options.includes(chosen) ? chosen : '';
  const points = useMemo(
    () =>
      rows
        .flatMap((m) => {
          const b = m.bonds.find((b) => b.stack != null && (!choice || choice === b.name));
          return b ? [{ m, b }] : [];
        })
        .slice(0, 20)
        .reverse(),
    [rows, choice],
  );
  const recent = rate(points.map((p) => p.m));
  const option = useMemo(
    () => ({
      tooltip,
      grid: { left: 44, right: 16, top: 52, bottom: 32 },
      yAxis: axis,
      xAxis: {
        type: 'category',
        data: points.map((p) => p.m.date + ' · ' + p.m.strategy + ' · ' + p.b.name),
        axisTick: { show: false },
        axisLine: { lineStyle: { color: '#ffffff22' } },
        axisLabel: {
          interval: 0,
          formatter: (_: string, i: number) => '{' + points[i].m.result + '| }',
          rich: Object.fromEntries(
            ['win', 'loss', 'unknown'].map((k, i) => [
              k,
              { width: 11, height: 11, backgroundColor: ['#4fd18b', '#f0524f', '#6b717a'][i] },
            ]),
          ),
        },
      },
      series: [
        {
          ...growth,
          name: choice || '最高叠层',
          data: points.map((p) => p.b.stack),
          label: {
            ...growth.label,
            formatter: ({ dataIndex: i }: { dataIndex: number }) => '{b' + i + '| }\n' + points[i].b.stack,
            rich: Object.fromEntries(
              points.map(({ b }, i) => [
                'b' + i,
                { width: 15, height: 15, lineHeight: 20, backgroundColor: { image: bondUrl(b.id) } },
              ]),
            ),
          },
        },
      ],
    }),
    [points, choice],
  );
  return (
    <div class="overview-container">
      <header class="career-banner">
        <div class="career-bg">
          <img class="career-bg-img" src={new URL('./season.webp', import.meta.url).href} />
          <div class="career-bg-mask" />
        </div>
        <div class="career-inner">
          <div class="career-left">
            <div class="career-avatar">
              <span class="career-avatar-fb">卫</span>
            </div>
            <div class="career-identity">
              <div class="career-title-row">
                <h1 class="career-name">
                  {demo ? '演示复盘档案' : legacy ? '旧版复盘档案' : cloud ? cloud.nickName : '本地复盘档案'}
                </h1>
                <span class="career-season-tag">
                  {legacy
                    ? mixed
                      ? '本地与旧版 · 只读'
                      : '旧版 · 结算概要'
                    : demo
                      ? '固定样本 · 与本地记录隔离'
                      : cloud
                        ? mixed
                          ? '合并 · 本地峰值与官方结算'
                          : cloud.seasonName + ' · 森空岛结算'
                        : 'Live 记录 · 盟约峰值'}
                </span>
              </div>
            </div>
          </div>
          <div class="career-right">
            <div class="career-wr" title="胜率按通关与失败局计算，未判定局不参与。Live 通关由分析引擎推断。">
              <span class="career-wr-val" style={{ color: wr.color }}>
                {wr.text}
              </span>
              <span class="career-wr-cap">胜率</span>
              <span class="career-wr-total">
                <b>{rows.length}</b> 局
              </span>
              <span class="w num">{wr.wins} 胜</span>
              <span class="l num">{wr.losses} 负</span>
              {rows.length > wr.wins + wr.losses && <span>{rows.length - wr.wins - wr.losses} 未判定</span>}
            </div>
          </div>
        </div>
      </header>
      {cloud && (
        <div class="index-note">
          {cloud.seasonName} · 森空岛 {cloud.recent.length} 局
          {cloud.career && (
            <>
              {' '}
              · 镀层 {cloud.career.platedCount} · 徽章 {cloud.career.totalBadges} ·{' '}
              {cloud.career.topTitles.map((t) => t.name).join(' / ')}
            </>
          )}
          {mixed && (
            <>
              {' '}
              · 当前筛选关联 {rows.filter((r) => r.file && r.official).length}{' '}
              局，未能确认同局的记录分别保留，可能重复
            </>
          )}
        </div>
      )}
      {legacy && mixed && (
        <div class="index-note">
          已关联 {rows.filter((r) => r.file && r.official).length} 局 ·
          仅本地记录提供回合与回放，未能确认同局的概要单列，可能重复
        </div>
      )}
      <section class="card ov-kpi-card">
        <div class="ov-kpi-strip">
          {metrics(rows).map((v, i) => (
            <div class="ov-kpi-item" title={v.n ? '有效样本 ' + v.n + ' 局' : '暂无可靠统计'}>
              <div class="ov-kpi-label">
                {captions[i]}
                {v.n > 0 && v.n < 5 && <span class="low-sample">样本少</span>}
              </div>
              <div class="ov-kpi-val">{v.text}</div>
            </div>
          ))}
        </div>
      </section>
      <section class="card trend-card">
        <div class="card-head">
          <div class="card-title-group">
            <h2>近期走势</h2>
            <span class="recent-wl-summary">
              近 {points.length} 局 · <b class="w">{recent.wins}胜</b> <b class="l">{recent.losses}负</b>
            </span>
          </div>
          <div class="trend-head-right">
            <select class="gf-select" value={choice} onChange={(e) => setChosen(e.currentTarget.value)}>
              <option value="">每局最高</option>
              {options.map((n) => (
                <option>{n}</option>
              ))}
            </select>
          </div>
        </div>
        {points.length ? (
          <Plot
            className="ov-trend-chart"
            option={option}
            count={points.length}
            pick={(i) => open(points[i].m.id)}
          />
        ) : (
          <p>暂无可用的盟约层数</p>
        )}
      </section>
      <Rankings rows={rows} filter={filter} />
    </div>
  );
});
