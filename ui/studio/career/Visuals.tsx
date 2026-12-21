import { useEffect, useRef, useState } from 'preact/hooks';
import type { EChartsCoreOption } from 'echarts/core';
import type { Bond, Unit, Round } from './model';
import { damageText, sum } from './model';
import bands from './bands.json';

const base = window.api?.assetsBase;
export const bondUrl = (id: string) => base + '/covenant-icons/' + encodeURIComponent(id) + '.png';
export function Icon({ name, src, size }: { name: string; src?: string; size: number }) {
  const [bad, setBad] = useState('');
  return (
    <span class="gi" style={{ '--gi-size': size + 'px' }} title={name}>
      {src && src !== bad ? (
        <img class="gi-img" src={src} alt={name} onError={() => setBad(src)} />
      ) : (
        <span class="gi-fallback">{name.slice(0, 1)}</span>
      )}
    </span>
  );
}
export function Strategy({ name, size = 36 }: { name: string; size?: number }) {
  const id = (bands as Record<string, string>)[name];
  return (
    <Icon name={name} size={size} src={id ? new URL(`./bands/${id}.webp`, import.meta.url).href : undefined} />
  );
}
export function BondIcon({ bond, size = 22 }: { bond: Bond; size?: number }) {
  return (
    <span class="gi-bond" style={{ '--gi-size': size + 'px' }}>
      <Icon name={bond.name} size={size} src={bondUrl(bond.id)} />
      <b class="gi-stack">{bond.stack ?? ''}</b>
    </span>
  );
}
export function Piece({ unit: u, top = 0, size = 52 }: { unit: Unit; top?: number; size?: number }) {
  return (
    <div class={'squad-unit ' + (u.elite ? 'is-upgraded ' : '') + (top ? 'has-dmg' : '')}>
      <Icon size={size} name={u.name} src={base + '/operator-avatars/' + encodeURIComponent(u.av) + '.png'} />
      <div class="squad-unit-name">{u.name}</div>
      <div class="squad-equips">
        {u.gear?.map((g) => (
          <Icon size={18} name={g} src={base + '/equipment-icons/' + encodeURIComponent(g) + '.png'} />
        ))}
      </div>
      {top > 0 && (
        <div class={'squad-dmg ' + (u.damage === top ? 'is-top' : '')}>
          <div class="squad-dmg-bar">
            <i style={{ width: ((u.damage ?? 0) / top) * 100 + '%' }} />
          </div>
          <div class="squad-dmg-val" title={u.damage?.toLocaleString()}>
            {u.included ? <small>已合计</small> : damageText(u.damage)}
          </div>
          {u.dps != null && <div class="squad-dmg-dps">DPS {u.dps.toLocaleString()}</div>}
          {u.combined && <span class="dmg-group">{u.combined} 名合计</span>}
        </div>
      )}
    </div>
  );
}

type PlotProps = { className?: string; option: EChartsCoreOption; pick?: (index: number) => void; count?: number };
export function Plot({ className = 'chart-box', option, pick, count = 0 }: PlotProps) {
  const host = useRef<HTMLDivElement>(null);
  const handler = useRef(pick);
  handler.current = pick;
  useEffect(() => {
    let closed = false;
    const node = host.current!;
    let chart: ReturnType<typeof import('./charts').init> | undefined;
    const observer = new ResizeObserver(async () => {
      if (!node.clientWidth || !node.clientHeight) return;
      if (chart) {
        chart.resize();
        return;
      }
      const { init } = await import('./charts');
      if (closed || chart || !node.clientWidth || !node.clientHeight) return;
      chart = init(node);
      chart.setOption({
        animation: false,
        textStyle: { fontFamily: 'Bahnschrift, Microsoft YaHei UI' },
        ...option,
      });
      if (count)
        chart.getZr().on('click', (event) => {
          const xy = [event.offsetX, event.offsetY];
          if (!chart?.containPixel('grid', xy)) return;
          const index = chart.convertFromPixel({ xAxisIndex: 0 }, xy[0]) as number;
          if (index >= 0 && index < count) handler.current?.(index);
        });
    });
    observer.observe(node);
    return () => {
      closed = true;
      observer.disconnect();
      chart?.dispose();
    };
  }, [option, count]);
  return <div ref={host} class={className} />;
}

export const tooltip = {
  trigger: 'axis',
  renderMode: 'richText',
  backgroundColor: '#191c20',
  borderColor: '#393c41',
  textStyle: { color: '#eceef0' },
  confine: true,
};
export const axis = {
  type: 'value',
  min: 0,
  minInterval: 1,
  axisLabel: { color: '#8d949e' },
  splitLine: { lineStyle: { color: '#ffffff11', type: 'dashed' } },
};
export const growth = {
  type: 'line',
  smooth: 0.32,
  smoothMonotone: 'x',
  symbol: 'circle',
  symbolSize: 6,
  color: '#ffcc00',
  lineStyle: { width: 2.3 },
  itemStyle: { borderWidth: 1.5, borderColor: '#131518' },
  label: { show: true, position: 'top', distance: 4, color: '#eceef0', fontWeight: 600, fontSize: 11 },
  areaStyle: {
    color: {
      type: 'linear',
      x: 0,
      y: 0,
      x2: 0,
      y2: 1,
      colorStops: [
        { offset: 0, color: 'rgba(255,204,0,.22)' },
        { offset: 1, color: 'rgba(255,204,0,0)' },
      ],
    },
  },
};

function Ring({ title, labels, values }: { title: string; labels: string[]; values: number[] }) {
  const colors = ['#3a9be6', '#2ec5d3', '#a98bf5', '#ffcc00', '#4fd18b', '#686e78'];
  const total = sum(values);
  return (
    <div class="finance-box">
      <div class="finance-ring">
        <Plot
          option={{
            tooltip: { ...tooltip, trigger: 'item' },
            color: colors,
            series: [
              {
                type: 'pie',
                radius: ['67%', '86%'],
                label: { show: false },
                data: labels.map((name, i) => ({ name, value: values[i] })),
              },
            ],
          }}
        />
        <div class="finance-center">
          {title}
          <strong>{total}G</strong>
        </div>
      </div>
      <div class="finance-key">
        {labels.map((name, i) => (
          <div>
            <i style={{ background: colors[i] }} />
            {name}
            <b>{values[i]}G</b>
            <span>{total ? Math.round((values[i] / total) * 100) : 0}%</span>
          </div>
        ))}
      </div>
    </div>
  );
}
export function Finance({ rows, number, select }: { rows: Round[]; number: number; select: (n: number) => void }) {
  const list = number ? rows.filter((r) => r.number === number) : rows;
  const covered = list.filter((r) => r.expenses);
  const missing = number ? list.length - covered.length : (rows.at(-1)?.number ?? 0) - covered.length;
  const unspent = sum(covered.map((r) => r.source?.finance?.closing ?? 0));
  const paid = sum(covered.map((r) => r.source?.finance?.paid ?? 0));
  const free = sum(covered.map((r) => r.source?.finance?.free ?? 0));
  const totals = (key: 'income' | 'expenses', length: number) =>
    Array.from({ length }, (_, i) => sum(covered.map((r) => r[key]?.[i] ?? 0)));
  return (
    <div class="card finance-card">
      <div class="card-head">
        <h3>资金收支</h3>
        <select class="gf-select" value={number} onChange={(e) => select(+e.currentTarget.value)}>
          <option value="0">全部回合</option>
          {rows.map((r) => (
            <option value={r.number}>第 {r.number} 回合</option>
          ))}
        </select>
      </div>
      {!!covered.length && (
        <div class="finance-pair">
          {covered.every((r) => r.income) ? (
            <Ring
              title="收入"
              labels={['基础', '远见', '装备', '出售', '悬赏', '其他']}
              values={totals('income', 6)}
            />
          ) : (
            <p>上回合结余缺失，无法计算收入。</p>
          )}
          <Ring title="支出" labels={['干员', '装备', '刷新', '升本']} values={totals('expenses', 4)} />
        </div>
      )}
      {list.some((r) => r.source) && (
        <small>
          {missing > 0 && <span class="tag tag-warn">{missing} 回合缺少完整回执或余额，已排除</span>}
          {covered.length > 0 && (
            <>
              已对账 {covered.length} 回合 · 付费刷新 {paid} 次，免费 {free} 次 ·
              {unspent > 0 && <>开战余款合计 {unspent}G · </>}收入分类为推算，未确认的来源计入其他
            </>
          )}
        </small>
      )}
    </div>
  );
}
