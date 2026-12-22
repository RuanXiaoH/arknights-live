// Reference: stronghold_stats/net/ledger.py and ui/web/js/network-trends.js.
// Only server snapshots can move money. A client request alone never does.
import type { Frame, ViewState } from './engine';
import type { ChessData } from './chess';
import type { ReviewRound } from './review';
import { parsePlayerBondTable, parseTeamBondTables } from './bonds';
import { parseShop, parsePlayerContents } from './parsers';

export interface Finance {
  opening: number | null;
  closing: number | null;
  expenses: number[]; // unit, gear, refresh, upgrade
  income: number[]; // base, vision, gear, sale, bounty, other
  free: number;
  paid: number;
  unknown: number;
  complete: boolean;
  incomeKnown: boolean;
  difference: number | null;
}
type Snap = {
  gold: number;
  tier: number;
  seq: number;
  type: number;
  vision?: number;
  active?: boolean;
  goods: ReturnType<typeof parseShop>;
  pieces: Set<number>;
  gear: Set<number>;
};
type Row = { value: Finance; first?: Snap; last?: Snap; pending: Frame[] };
const total = (a: number[]) => a.reduce((v, n) => v + n, 0);

export class FinanceLedger {
  private rows = new Map<number, Row>();
  private confirmed = new Set<number>();
  private identifiers: Set<number>;
  constructor(
    private chess: ChessData,
    private seat: number,
  ) {
    this.identifiers = new Set([...chess.bonds.values()].map((b) => b.identifier));
  }
  feed(f: Frame, st: ViewState) {
    const n = st.round;
    if (n < 1 || (st.phase !== 'prep' && st.phase !== 'battle')) return;
    let row = this.rows.get(n);
    if (!row) {
      row = {
        pending: [],
        value: {
          opening: null,
          closing: null,
          expenses: [0, 0, 0, 0],
          income: [0, 0, 0, 0, 0, 0],
          free: 0,
          paid: 0,
          unknown: 0,
          complete: false,
          incomeKnown: false,
          difference: null,
        },
      };
      this.rows.set(n, row);
    }
    const v = row.value;
    if (v.closing != null) return;
    const p = f.data;
    if (f.dir === 'c2s') {
      if ([315, 317, 321, 323, 325].includes(f.msg)) row.pending.push(f);
      return;
    }
    if (![302, 306, 354].includes(f.msg)) return;
    const receipt = f.msg === 354;
    const key = (x: Buffer) => (x.length >= 4 ? x.readUInt32BE(0) : -1);
    if (receipt) {
      if (p.length < 7 || p.readUIntBE(4, 3) !== 1) {
        row.pending = row.pending.filter((a) => a.msg !== 317 || key(a.data) !== key(p));
        return;
      }
      if (this.confirmed.has(key(p))) return;
    }
    const scene = f.msg === 302;
    const team = scene ? parseTeamBondTables(p, this.identifiers).find((t) => t.seat === this.seat) : undefined;
    const pos = scene ? team?.shelf : receipt ? 19 : 12;
    if (
      pos == null ||
      pos < 12 ||
      p[pos - 12] !== this.seat ||
      p[pos - 9] !== n ||
      pos + 1 + 5 * p[pos] >= p.length
    )
      return;
    if (receipt) this.confirmed.add(key(p));
    const table = team?.table ?? parsePlayerBondTable(p, pos, this.identifiers);
    const vision = table?.rows.find((t) => t.identifier === this.chess.bonds.get('visiShip')?.identifier);
    const roster = parsePlayerContents(p, pos, this.chess.charIds, this.chess.itemIds)?.roster;
    const snap: Snap = {
      gold: p[pos - 7],
      tier: p[pos - 8],
      seq: p[pos + 1 + 5 * p[pos]],
      type: p[pos - 4],
      vision: vision?.stackCount,
      active: vision?.active,
      goods: parseShop(p, pos),
      pieces: new Set(roster?.chars.map((c) => c.entityId)),
      gear: new Set(roster?.items.map((i) => i.entityId)),
    };
    const old = row.last;
    row.last = snap;
    const pending = row.pending.splice(0);
    if (!old) {
      if (scene && st.phase === 'prep' && !pending.length) {
        v.opening = snap.gold;
        row.first = snap;
      } else v.unknown++;
    } else {
      const op = pending.length === 1 ? pending[0] : undefined;
      const d = snap.gold - old.gold;
      const visionReward =
        snap.active && snap.vision != null && old.vision != null
          ? 2 * Math.max(0, Math.floor(snap.vision / 10) - Math.floor(old.vision / 10))
          : 0;
      if (receipt) {
        const item =
          op?.msg === 317 && op.data.length >= 6 && key(op.data) === key(p)
            ? old.goods?.find((i) => i.index === op.data[4])
            : undefined;
        if (
          item &&
          op &&
          ((op.data[5] === 0 && old.type === 0) || (op.data[5] === 1 && [1, 2].includes(old.type)))
        ) {
          const cost = op.data[5] === 1 ? 0 : item.price;
          const index = this.chess.itemIds.has(item.chess) ? 1 : this.chess.charIds.has(item.chess) ? 0 : -1;
          if (index < 0 || d + cost < 0) v.unknown++;
          else {
            v.expenses[index] += cost;
            if (d + cost === visionReward) v.income[1] += d + cost;
            else if (d + cost > 0) {
              v.income[5] += d + cost;
              v.unknown++;
            }
          }
        } else v.unknown++;
      } else if (
        op?.msg === 315 &&
        (snap.seq === (old.seq + 1) % 256 ||
          (old.seq === 127 &&
            snap.seq === 0 &&
            snap.goods &&
            JSON.stringify(snap.goods) !== JSON.stringify(old.goods))) &&
        d <= 0
      ) {
        v.expenses[2] -= d;
        if (d === 0) v.free++;
        else v.paid++;
      } else if (op?.msg === 321 && snap.tier === old.tier + 1 && d <= 0) v.expenses[3] -= d;
      else if (
        op?.msg === 325 &&
        roster &&
        ((old.pieces.has(key(op.data)) && !snap.pieces.has(key(op.data)) && op.data[4] === 0) ||
          (old.gear.has(key(op.data)) && !snap.gear.has(key(op.data)) && op.data[4] === 1)) &&
        d >= 0
      )
        v.income[3] += d;
      else if (d > 0 && (!pending.length || op?.msg === 323) && visionReward === d) v.income[1] += d;
      else if (
        d > 0 &&
        op?.msg === 323 &&
        roster &&
        old.gear.has(key(op.data.subarray(4))) &&
        !snap.gear.has(key(op.data.subarray(4)))
      )
        v.income[2] += d;
      else if (d !== 0 || pending.some((x) => x.msg !== 323) || old.tier !== snap.tier) v.unknown++;
    }
    if (scene && st.phase === 'battle') v.closing = snap.gold;
  }
  finish(rounds: ReviewRound[], strategy: string) {
    for (const r of rounds) {
      const row = this.rows.get(r.round);
      if (!row) continue;
      const n = r.round,
        prev = this.rows.get(n - 1),
        v = row.value;
      r.finance = v;
      if (v.opening == null) continue;
      const carry = /坎诺特|利滚利|band_cannot/.test(strategy) && n > 1 ? prev?.value.closing : 0;
      v.incomeKnown = carry != null && v.opening >= carry;
      if (v.closing != null) v.difference = v.opening + total(v.income) - total(v.expenses) - v.closing;
      v.complete = v.difference === 0 && !v.unknown && !row.pending.length;
      if (!v.incomeKnown) continue;
      let opening = v.opening - carry!;
      const base = /得闲饮茶|band_lmlee|^老鲤/.test(strategy) && n <= 3 ? (n === 3 ? 15 : 0) : Math.min(n + 3, 11);
      v.income[0] = Math.min(opening, base);
      opening -= v.income[0];
      const prior = rounds.find((p) => p.round === n - 1);
      if (
        prior &&
        prior.summary.leaks === 0 &&
        prior.summary.kills != null &&
        prior.summary.kills > prior.summary.enemyTotal
      ) {
        const bounty = (prior.preBattleState.extraEnemies ?? []).filter(
          (x) => x.kind === 'bounty' && x.id === prior.preBattleState.bounty?.enemyId,
        );
        if (bounty.length === 1 && bounty[0].count === 1 && bounty[0].reward <= opening) {
          v.income[4] = bounty[0].reward;
          opening -= v.income[4];
        }
      }
      // R14 battle gains cannot be separated from R15 rest gains in every replay.
      if (
        n !== 15 &&
        prev?.value.closing != null &&
        prev.last?.active &&
        prev.last.vision != null &&
        row.first?.vision != null
      ) {
        const expected = 2 * Math.max(0, Math.floor(row.first.vision / 10) - Math.floor(prev.last.vision / 10));
        if (expected <= opening) {
          v.income[1] += expected;
          opening -= expected;
        }
      }
      v.income[5] += opening;
    }
  }
}
