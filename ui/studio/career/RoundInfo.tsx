import type { ShopProduct } from '@engine/engine';
import { type Round, shopGroups } from './model';
import { Icon } from './Visuals';

const equip = (name: string) => window.api?.assetsBase + '/equipment-icons/' + encodeURIComponent(name) + '.png';

export function SpareItems({ r }: { r: Round }) {
  if (!r.state?.beq.length) return null;
  return (
    <div class="rr-group">
      <b>未装备的道具</b>
      <div class="lineup-spare">
        {r.state.beq.map((item) => (
          <span class={'lineup-item' + (item.gold ? ' is-elite' : '')}>
            <Icon name={item.full} src={equip(item.full)} size={24} />
            {item.full}
          </span>
        ))}
      </div>
    </div>
  );
}

function Product({ item }: { item: ShopProduct }) {
  const name = item.n + (item.standInFor ? ' · 替补 ' + item.standInFor : '');
  const src =
    item.kind === 'item'
      ? equip(item.n)
      : item.av
        ? window.api?.assetsBase + '/operator-avatars/' + encodeURIComponent(item.av) + '.png'
        : undefined;
  return <Icon name={name} size={32} src={src} />;
}

export function Shop({ r }: { r: Round }) {
  const shop = r.source?.shop;
  if (!shop) return null;
  const groups = shopGroups(shop);
  const bought = new Set(groups.filter((a) => a.kind === 'buy').map((a) => a.product.chess));
  const seen = [...shop.seen].sort((a, b) => Number(bought.has(b.chess)) - Number(bought.has(a.chess)));
  return (
    <div class="rr-group shop-group">
      <div class="shop-heading">
        <b>商店操作</b>
        <span title="按客户端请求统计，刷新次数含免费刷新。实际收支以结算数据为准。">
          操作记录{shop.refreshes > 0 && ' · 刷新 ×' + shop.refreshes}
        </span>
      </div>
      {groups.length > 0 ? (
        <div class="rr-ops">
          {groups.map(({ kind, product, count }) => (
            <span class={'rr-op is-' + kind} title={product.n}>
              <Product item={product} />
              <i>{{ buy: '买', pick: '选', sell: '卖' }[kind]}</i>
              <small>{product.n}</small>
              {count > 1 && <strong>×{count}</strong>}
            </span>
          ))}
        </div>
      ) : (
        !shop.refreshes && <span class="rr-empty">未记录到商店操作</span>
      )}
      {!!seen.length && (
        <details class="rr-seen" key={r.number}>
          <summary>
            本回合刷到的商品<small>{seen.length} 种 · 按棋子编号去重</small>
          </summary>
          <div class="rr-ops">
            {seen.map((item) => (
              <span class={'rr-op ' + (bought.has(item.chess) ? 'is-taken' : 'is-passed')}>
                <Product item={item} />
              </span>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}

export function RoundEvents({ r }: { r: Round }) {
  const decisions = r.source?.changes.decisions ?? [];
  const bounty = r.state?.bounty;
  const picks = r.source?.shop.actions.filter((a) => a.kind === 'pick').length ?? 0;
  if (!decisions.length && !bounty && !picks) return null;
  return (
    <div class="rr-group">
      <b>事件与奖励</b>
      <div>
        {decisions.map((d) => (
          <div class="lineup-line">
            <span class="rr-key">{d.kind}</span>
            <b>{d.pick}</b>
            {d.detail && <small>{d.detail}</small>}
            {!!d.alternatives.length && <small>未选　{d.alternatives.join('、')}</small>}
          </div>
        ))}
        {bounty && !decisions.some((d) => d.pick === bounty.name.trim()) && (
          <div class="lineup-line">
            <span class="rr-key">生效悬赏</span>
            <b>{bounty.name.trim()}</b> ×{bounty.count}
          </div>
        )}
        {picks > 0 && (
          <div class="lineup-line">
            <span class="rr-key">三选一奖励</span>
            <b>{picks} 次</b>
          </div>
        )}
      </div>
    </div>
  );
}

export function RoundNumbers({ r }: { r: Round }) {
  const shop = r.source?.shop;
  const tier =
    shop?.openingTerm != null && r.tier != null && shop.openingTerm !== r.tier
      ? shop.openingTerm + ' → ' + r.tier
      : r.tier;
  const tiles = [
    ['首笔余额', r.gold, ''],
    ['商店等级', tier, 'is-tier'],
    ...(r.source?.isBoss
      ? []
      : [
          ['漏怪', r.leaks, r.leaks ? 'is-leak' : ''],
          ...(r.cover != null
            ? [
                ['帮队友兜住', r.cover, 'is-cover'],
                ['被兜住', r.saved, ''],
                ['最终漏怪', r.through, ''],
              ]
            : []),
          ...(r.source ? [['扣血', r.hpLoss, r.hpLoss ? 'is-leak' : '']] : []),
        ]),
    ...(r.source && r.hp == null
      ? [[r.state?.phase === 'battle' ? '开战生命' : '快照生命', r.state?.hp, '']]
      : [['剩余生命', r.hp, '']]),
  ];
  return (
    <div class="rr-tiles">
      {tiles.map(([label, value, cls]) => (
        <div class={'rr-tile ' + (value == null ? 'dim' : cls)}>
          <span>{label}</span>
          <b>{value ?? '—'}</b>
        </div>
      ))}
    </div>
  );
}
