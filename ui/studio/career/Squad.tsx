import { useState } from 'preact/hooks';
import type { MatchReview } from '@engine/review';
import { type Match, type Round, roundDamage, damageText } from './model';
import { bondUrl, BondIcon, Icon, Piece } from './Visuals';

export function MatchConfig({ review }: { review: MatchReview }) {
  const pool = review.finalState.banPool;
  if (!pool || !pool.bonds.length) return null;
  const banned = new Set(pool.bonds.map((b) => b.id));
  const catalog = review.covenantCatalog;
  const confirmed = pool.source === 'battle';
  const available =
    confirmed && pool.bonds.every((b) => catalog.some((c) => c.id === b.id))
      ? catalog.filter((b) => !banned.has(b.id)).sort((a, b) => Number(b.isFaction) - Number(a.isFaction))
      : [];
  return (
    <section class="card config-card" id="matchConfig">
      <div class="card-head">
        <h2>对局配置</h2>
      </div>
      <dl class="config-list">
        {!!available.length && (
          <div class="config-row">
            <dt title="根据本局盟约目录与禁用列表推得，与实际上场激活的盟约分开统计">开局可选</dt>
            <dd class="icon-chip-row">
              {available.map((b) => (
                <span class="icon-chip icon-only" title={b.shortDesc}>
                  <Icon name={b.name} size={26} src={bondUrl(b.id)} />
                  <span class="icon-chip-cap">{b.name}</span>
                </span>
              ))}
            </dd>
          </div>
        )}
        <div class="config-row">
          <dt>{confirmed ? '禁用盟约' : '赛前预选'}</dt>
          <dd class="icon-chip-row">
            {pool.bonds.map((b) => (
              <span
                class="icon-chip icon-only banned-bond"
                title={b.survivors.length ? '仍可使用 · ' + b.survivors.map((u) => u.name).join('、') : b.name}
              >
                <span class="ban-image">
                  <Icon name={b.name} size={26} src={bondUrl(b.id)} />
                  <i class="gi-ban-slash" />
                </span>
                <span class="icon-chip-cap">{b.name}</span>
              </span>
            ))}
          </dd>
        </div>
      </dl>
    </section>
  );
}

export function Squad({ match, review, list }: { match: Match; review?: MatchReview; list: Round[] }) {
  const [selected, setSelected] = useState<number>();
  const bosses = list.filter((r) => r.source?.isBoss);
  const current = bosses.find((r) => r.number === selected) ?? list.at(-1);
  const report = review && current ? roundDamage(review, current) : null;
  const units = report?.units ?? match.units;
  if (!units.length && !bosses.length) return null;
  const top = Math.max(0, ...units.map((u) => u.damage ?? 0));
  return (
    <section class="card squad-card">
      <div class="card-head">
        <h2>{current === list.at(-1) ? '最终阵容' : '首领战阵容'}</h2>
        <div class="squad-head-tags">
          {match.demo ? (
            <span class="tag">演示数据</span>
          ) : (
            current && (
              <span class="tag">
                R{current.number} · {current.state?.phase === 'battle' ? '开战阵容' : '近似快照'}
              </span>
            )
          )}
          {report?.partial && <span class="tag tag-warn">伤害记录不完整</span>}
          {report?.share != null && <span class="tag">本方占比 {(100 * report.share).toFixed(1)}%</span>}
          {report?.total != null && (
            <span class="tag ok" data-boss-total>
              {report.source === 'ranking' ? '榜单伤害' : '本方伤害'} {report.total.toLocaleString()}
            </span>
          )}
          {report?.duration != null && (
            <span class="tag" title="DPS 按该回合记录的作战时长计算">
              {report.duration.toFixed(1)} 秒
            </span>
          )}
        </div>
      </div>
      <div class="squad-operators">
        {units.map((u) => (
          <Piece unit={u} top={top} />
        ))}
      </div>
      {report && report.extra.length > 0 && (
        <div class="squad-dmg-extra">
          另计伤害　{report.extra.map((o) => o.name + ' ' + damageText(o.damage)).join(' · ')}
        </div>
      )}
      {units.some((u) => u.combined) && (
        <div class="squad-dmg-extra">同一棋子编号的多名干员共用一份伤害记录，合计值只显示一次。</div>
      )}
      <div class="squad-sub-bar">
        <div class="squad-cov-group">
          {current?.bonds.map((b) => (
            <div class="squad-cov-item" title={current.state?.phase === 'battle' ? '开战层数' : '快照层数'}>
              <BondIcon bond={b} size={32} />
              <span class="squad-cov-name">{b.name}</span>
            </div>
          ))}
        </div>
        {!!bosses.length && (
          <div class="squad-boss-row">
            {bosses.map((b) => {
              const summary = b.source!.summary;
              const title = summary.bossName || '首领战';
              return (
                <button
                  class={'boss-pill has-icon is-switch' + (b === current ? ' is-active' : '')}
                  data-boss={b.number}
                  aria-pressed={b === current}
                  onClick={() => setSelected(b.number)}
                >
                  <Icon
                    name={title}
                    size={34}
                    src={
                      summary.bossEnemyId
                        ? window.api?.assetsBase +
                          '/enemy-icons/' +
                          encodeURIComponent(summary.bossEnemyId) +
                          '.png'
                        : undefined
                    }
                  />
                  <span class="boss-pill-tag">R{b.number}</span>
                  {title}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
