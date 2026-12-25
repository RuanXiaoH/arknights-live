import { useState } from 'preact/hooks';
import { sum, type Round } from './model';
import { useTween } from './motion';
import { Count, percent } from './Visuals';

const incomeCats: Array<[string, string]> = [
  ['基础发放', '#3987e5'],
  ['远见', '#9085e9'],
  ['装备', '#199e70'],
  ['出售收入', '#c98f0a'],
  ['悬赏收入', '#d95926'],
  ['其他', '#6f757e'],
];
const costCats: Array<[string, string]> = [
  ['干员', '#3987e5'],
  ['装备', '#199e70'],
  ['刷新', '#9085e9'],
  ['升本', '#c98f0a'],
  ['其他', '#6f757e'],
];
const gapHint = '有少量差额没有找到对应的操作，已计入「其他」';
const SIZE = 168,
  R = 72,
  LOOP = 2 * Math.PI * R;

/** 整局资金：花费与获取两种视图，圆环与列表联动。 */
export function Money({ rows }: { rows: Round[] }) {
  const [gain, setGain] = useState(false),
    [hover, setHover] = useState('');
  const spent = rows.filter((r) => r.expenses);
  const got = spent.filter((r) => r.income);
  const from = gain ? got : spent;
  const slices = (gain ? incomeCats : costCats)
    .map(([name, color], i) => ({ name, color, v: sum(from.map((r) => (gain ? r.income : r.expenses)?.[i] ?? 0)) }))
    .filter((s) => s.v > 0)
    .sort((a, b) => b.v - a.v);
  const total = sum(slices.map((s) => s.v));
  const missing = rows.filter((r) => !(gain ? r.income : r.expenses));
  const gap = rows.some((r) => r.source?.finance?.gap);
  // 各段的起止角一起过渡，切换花费和获取时圆环会重新分配。
  const ends = useTween(
    Array.from({ length: 6 }, (_, i) => (total ? sum(slices.slice(0, i + 1).map((s) => s.v)) / total : 0)),
    900,
    150,
  );
  return (
    <div class="money">
      <div class="sec-head">
        <h2>整局资金</h2>
        {missing.length > 0 && missing.length < rows.length && (
          <span class="short-of" title={missing.map((r) => 'R' + r.number).join('、')}>
            缺 {missing.length} 回合
          </span>
        )}
        <div class="pills end">
          <button class={gain ? '' : 'on'} aria-pressed={!gain} onClick={() => setGain(false)}>
            花费
          </button>
          <button class={gain ? 'on' : ''} aria-pressed={gain} onClick={() => setGain(true)}>
            获取
          </button>
        </div>
      </div>
      <div class={'money-in' + (hover ? ' has-hover' : '')} onMouseLeave={() => setHover('')}>
        <div class="donut">
          <svg viewBox={`0 0 ${SIZE} ${SIZE}`} aria-hidden="true">
            <circle class="rest" cx={SIZE / 2} cy={SIZE / 2} r={R} />
            {slices.map((s, i) => {
              const a = i ? ends[i - 1] : 0,
                len = Math.max(0, (ends[i] - a) * LOOP - (slices.length > 1 ? 3 : 0));
              return (
                <circle
                  class={hover === s.name ? 'on' : ''}
                  cx={SIZE / 2}
                  cy={SIZE / 2}
                  r={R}
                  stroke={s.color}
                  stroke-dasharray={`${len} ${LOOP}`}
                  stroke-dashoffset={-a * LOOP}
                  transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}
                  onMouseEnter={() => setHover(s.name)}
                />
              );
            })}
          </svg>
          <div class="donut-mid">
            {from.length ? (
              <>
                <b>
                  <Count v={total} ms={900} text={(v) => String(Math.round(v))} />
                </b>
                <span>G</span>
              </>
            ) : (
              <b>—</b>
            )}
          </div>
        </div>
        <div class="money-list">
          {slices.map((s) => (
            <div key={s.name} class={hover === s.name ? 'on' : ''} title={gap && s.name === '其他' ? gapHint : undefined} onMouseEnter={() => setHover(s.name)}>
              <i style={{ background: s.color }} />
              <span>{s.name}</span>
              <b>{s.v}</b>
              <em>{percent(s.v / total)}</em>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
