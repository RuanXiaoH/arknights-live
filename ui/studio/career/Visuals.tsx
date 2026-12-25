import { useEffect, useRef, useState } from 'preact/hooks';
import type { EChartsCoreOption } from 'echarts/core';
import type { Bond } from './model';
import { useTween } from './motion';
import bands from './bands.json';

const base = window.api?.assetsBase;
export const bondUrl = (id: string) => base + '/covenant-icons/' + encodeURIComponent(id) + '.png';
export const avatarUrl = (av: string) => base + '/operator-avatars/' + encodeURIComponent(av) + '.png';
export const equipUrl = (name: string) => base + '/equipment-icons/' + encodeURIComponent(name.replace(/^精锐/, '')) + '.png';
export const enemyUrl = (id: string) => base + '/enemy-icons/' + encodeURIComponent(id) + '.png';
export function Icon({ name, src, size, cls = '' }: { name: string; src?: string; size: number; cls?: string }) {
  const [bad, setBad] = useState('');
  return (
    <span class={'gi' + (cls ? ' ' + cls : '')} style={{ '--gi-size': size + 'px' }} title={name}>
      {src && src !== bad ? (
        <img class="gi-img" src={src} alt={name} onError={() => setBad(src)} />
      ) : (
        <span class="gi-fallback">{name.slice(0, 1)}</span>
      )}
    </span>
  );
}
export function strategyUrl(name: string) {
  const map = bands as Record<string, string>;
  const bare = name.replace(/^[“"]+|[”"]+$/g, '');
  const id = map[name] ?? map[bare] ?? map[`“${bare}”`] ?? (/^band_[a-z0-9_]+$/i.test(name) ? name : undefined);
  return id ? base + '/strategy-icons/' + encodeURIComponent(id) + '.webp' : undefined;
}
export function Strategy({ name, size = 36 }: { name: string; size?: number }) {
  const src = strategyUrl(name);
  const fallback = name.replace(/^[“"「『《]+/, '').slice(0, 1) || name.slice(0, 1);
  const [bad, setBad] = useState('');
  return (
    <span class="gi gi-strategy" style={{ '--gi-size': size + 'px' }} title={name}>
      <span class="gi-strategy-main">
        {src && src !== bad ? (
          <img class="gi-img" src={src} alt={name} onError={() => setBad(src)} />
        ) : (
          <span class="gi-fallback">{fallback}</span>
        )}
      </span>
    </span>
  );
}
export function BondIcon({ bond, size = 22, stack = true, active = true }: { bond: Bond; size?: number; stack?: boolean; active?: boolean }) {
  const [bad, setBad] = useState('');
  const src = bondUrl(bond.id);
  const shown = stack && bond.stack != null && bond.stack > 0;
  return (
    <span
      class={'gi gi-bond' + (active ? '' : ' is-inactive') + (shown ? ' has-stack' : '')}
      style={{ '--gi-size': size + 'px' }}
      title={bond.name}
    >
      <span class="gi-bond-media">
        {src !== bad ? (
          <img class="gi-img" src={src} alt={bond.name} onError={() => setBad(src)} />
        ) : (
          <span class="gi-fallback">{bond.name.slice(0, 1)}</span>
        )}
      </span>
      {shown && <span class="gi-stack num">{bond.stack}</span>}
    </span>
  );
}
/** 万 / 亿 的缩写。单位按 scale 定，数字滚动时单位不会跳。 */
export function short(v: number, scale = v): [string, string] {
  if (scale >= 1e8) return [(v / 1e8).toFixed(2), '亿'];
  if (scale >= 1e4) return [(v / 1e4).toFixed(scale >= 1e6 ? 0 : 1), '万'];
  return [Math.round(v).toLocaleString(), ''];
}
export const percent = (v: number) => (v * 100).toFixed(v > 0 && v < 0.1 ? 1 : 0) + '%';
/** 滚动到目标值的数字。 */
export function Count({ v, ms, delay, text }: { v: number; ms?: number; delay?: number; text?: (v: number) => string }) {
  const [now] = useTween([v], ms, delay);
  if (text) return <>{text(now)}</>;
  const [num, unit] = short(now, v);
  return (
    <>
      {num}
      {unit && <small>{unit}</small>}
    </>
  );
}

type PlotProps = {
  className?: string;
  option: EChartsCoreOption;
  pick?: (index: number) => void;
  count?: number;
  setup?: (chart: ReturnType<typeof import('./charts').init>) => void;
};
export function Plot({ className = 'chart-box', option, pick, count = 0, setup }: PlotProps) {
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
      setup?.(chart);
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
