import { useMemo, useState } from 'preact/hooks';
import type { MatchReview } from '@engine/review';
import { Breakdown } from './Breakdown';
import { Glyph, Lineup } from './Lineup';
import { Money } from './Money';
import { roundsOf, type Match } from './model';
import { useEntering } from './motion';
import { BondPicker, hasSettle, layeredBonds, quietRound, Trend } from './Trend';

interface Props {
  match: Match;
  review?: MatchReview;
  replay: (ms: number) => void;
  error: string;
}
/** 复盘分析：整局总览。单回合的内容在棋盘回放里看。 */
export function Detail(props: Props) {
  const { match: m, review, error } = props;
  // 逐回合数据要读完整份录像，读完再一次显示，免得数字先空后满。
  if (m.file && !m.demo && !review && !error) return <div class="rv-loading">正在读取…</div>;
  return <Review {...props} />;
}

function Review({ match: m, review, replay, error }: Props) {
  const list = useMemo(() => m.demo ?? (review ? roundsOf(review) : []), [review, m.demo]);
  // 没录到开局时不知道模式，出现过协防就一定是联机。
  const coop = m.mode === '联机' || (!m.mode && list.some((r) => r.source?.summary.assist));
  const bonds = useMemo(() => layeredBonds(list, m.official, review?.covenantAttribution?.bonds), [list, m.official, review]);
  const [picked, setPicked] = useState('');
  const bond = bonds.find((b) => b.id === picked) ?? bonds[0];
  const entering = useEntering();
  return (
    <div class={'rv' + (entering ? ' is-entering' : '')}>
      {error && <p class="tag tag-warn rv-error">{error}</p>}
      <Lineup match={m} review={review} list={list} coop={coop} />
      {list.length > 0 && (
        <section class="flow">
          <div class="flow-trend">
            <div class="sec-head">
              <h2>逐回合走势</h2>
              <div class="legend">
                {list.some((r) => r.leaks != null) && (
                  <span>
                    <Glyph kind="leak" />
                    漏怪
                  </span>
                )}
                {coop && list.some((r) => r.cover != null) && (
                  <span>
                    <Glyph kind="cover" />
                    兜怪
                  </span>
                )}
                {list.some((r) => quietRound(r, coop)) && (
                  <span>
                    <i class="o" />
                    零漏
                  </span>
                )}
              </div>
              {bonds.length > 0 && <BondPicker list={bonds} value={bond?.id} pick={setPicked} />}
            </div>
            <Trend list={list} coop={coop} bond={bond} settle={hasSettle(list, bonds)} replay={m.file && !m.demo ? replay : undefined} />
          </div>
          {list.some((r) => r.expenses || r.source?.finance) && <Money rows={list} />}
        </section>
      )}
      {review && !list.length && <p class="rv-loading">没有逐回合数据</p>}
      {review && <Breakdown match={m} review={review} bonds={bonds} bond={picked || bond?.id} pick={setPicked} />}
    </div>
  );
}
