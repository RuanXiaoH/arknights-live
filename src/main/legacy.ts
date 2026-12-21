import type { ChessData } from '../engine/chess';
import type { SklandRecordItem } from './skland';

// Explicit file selection only. This link lives for one Studio session.
// Never load screenshot paths, auth tables or raw capture reports from the old DB.
export function readLegacy(file: string, chess: ChessData): SklandRecordItem[] {
  const { DatabaseSync } = require('node:sqlite') as typeof import('node:sqlite');
  const db = new DatabaseSync(file, { readOnly: true, allowExtension: false });
  const ids = new Map([...chess.bonds].map(([id, b]) => [b.name, id]));
  const time = (s: unknown) => (typeof s === 'string' ? Date.parse(s.replace(' ', 'T')) || 0 : 0);
  const json = (v: unknown) => {
    try {
      return JSON.parse(String(v));
    } catch {
      return null;
    }
  };
  try {
    db.exec('PRAGMA query_only=ON; PRAGMA trusted_schema=OFF;');
    const data = db
      .prepare(
        'SELECT started_at, ended_at, mode, difficulty, strategy, strategy_initiator, result, final_round, skland_total_gold_spent, final_covenants_json, active_non_stack_covenants_json, final_squad_json FROM matches WHERE is_demo=0 ORDER BY started_at DESC',
      )
      .all();
    return data.map((r, i) => {
      const stack = json(r.final_covenants_json) ?? {};
      const active = json(r.active_non_stack_covenants_json);
      const names = [
        ...new Set([
          ...Object.keys(stack),
          ...(Array.isArray(active) ? active.filter((x) => typeof x === 'string') : []),
        ]),
      ];
      const bonds = names
        .map((name) => ({
          id: ids.get(name) || 'unknown',
          name,
          active: true,
          layer: Number.isFinite(stack[name]) ? Number(stack[name]) : null,
        }))
        .sort((a, b) => (b.layer ?? -1) - (a.layer ?? -1));
      const squad = json(r.final_squad_json);
      const lineup = Array.isArray(squad)
        ? squad.flatMap((u) =>
            u && typeof u.name === 'string' && /^char_[a-zA-Z0-9_]+$/.test(u.char_id)
              ? [{ name: u.name, av: String(u.char_id), elite: !!u.is_upgraded }]
              : [],
          )
        : [];
      return {
        legacy: true,
        id: 'legacy-' + i,
        date: String(r.started_at).slice(0, 16),
        ts: time(r.started_at),
        startTs: time(r.started_at),
        endTs: time(r.ended_at),
        modeCode: r.mode === 'solo' ? 'SINGLE' : r.mode === 'coop' ? 'MULTI' : '',
        modeLabel: String(r.mode),
        difficultyLabel: String(r.difficulty).replace(/^规程等级\s*/, '规程等级 '),
        success: r.result === 'win',
        unknownResult: r.result !== 'win' && r.result !== 'loss',
        passRound: Number(r.final_round) || 0,
        initiator: String(r.strategy_initiator || ''),
        strategyId: '',
        strategyName: String(r.strategy) || '未知策略',
        bonds,
        topBondName: bonds[0]?.name || '',
        topBondLayer: bonds[0]?.layer ?? null,
        coinCost: r.skland_total_gold_spent == null ? undefined : Number(r.skland_total_gold_spent),
        lineup,
      };
    });
  } finally {
    db.close();
  }
}
