import { Account } from './Account';
import type { SklandGarrisonSummary } from '../../../src/main/skland';
import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { MatchReview, LocalHistoryMatchItem } from '@engine/review';
import { Row, Companion, type CompanionProps } from './Companion';
import { GuidePage } from './GuidePage';
import type { RecordSummary } from '../types';
import { Detail } from './Detail';
import { Overview } from './Overview';
import { BondIcon, Strategy } from './Visuals';
import { withOfficial, localMatch, matchesQuery, resultText, rate, type Match } from './model';
import './tokens.css';
import './base.css';
import './components.css';
import './overview.css';
import './match.css';
import './settings.css';
import './studio-career.css';

const tabs = ['总览', '对局', '攻略中心', '设置'] as const;
const blank = { mode: '', strategy: '', difficulty: '' };
type Props = {
  active: boolean;
  saved?: { name: string; continuing: boolean };
  rescan: number;
  companion: CompanionProps;
  records: RecordSummary[];
  guideRequest?: { file?: string };
  onReplay: (file: string, ms: number) => Promise<void>;
};

function useHistory(records: RecordSummary[], rescan: number) {
  const [history, setHistory] = useState<LocalHistoryMatchItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(0);
  const [failed, setFailed] = useState(false);
  const lastReset = useRef(0),
    initialized = useRef(false);
  useEffect(() => {
    if (!records.length && !initialized.current && !rescan) return;
    initialized.current = true;
    let current = true;
    const reset = rescan !== lastReset.current;
    lastReset.current = rescan;
    setLoading(true);
    setDone(0);
    setFailed(false);
    const unsub = window.api!.onCareerProgress(({ rows, done }) => {
      if (current) {
        setDone(done);
        setHistory(rows);
      }
    });
    void window
      .api!.careerIndex(reset)
      .then((rows) => {
        if (current) setHistory(rows);
      })
      .catch(() => {
        if (current) {
          setHistory([]);
          setFailed(true);
        }
      })
      .finally(() => {
        if (current) setLoading(false);
      });
    return () => {
      current = false;
      unsub();
    };
  }, [records, rescan]);
  const matches = useMemo(() => {
    const index = new Map(history.map((h) => [h.file, h]));
    return records.map((r) => localMatch(r, index.get(r.file))).sort((a, b) => b.date.localeCompare(a.date));
  }, [history, records]);
  return { matches, loading, done, failed };
}
export function Career({ active, saved, rescan, companion: l, records, guideRequest, onReplay }: Props) {
  const [cloud, setCloud] = useState<SklandGarrisonSummary | null>(null);
  const [scope, setScope] = useState('local');
  const [legacy, setLegacy] = useState<import('../../../src/main/skland').SklandRecordItem[]>([]);
  const [legacyError, setLegacyError] = useState('');
  const old = scope === 'old' || scope === 'legacy';
  async function attach() {
    try {
      const rows = await window.api!.openLegacy();
      if (!rows) return;
      if (!rows.length) {
        setLegacyError('数据库里没有非演示对局。');
        return;
      }
      setLegacy(rows);
      setScope('legacy');
      setLegacyError('');
      setExamples(null);
      setFilters(blank);
      setSelected('');
      setQuery('');
      setPage('总览');
    } catch {
      setLegacyError('无法读取，请检查是否为旧版 stronghold_stats.db。');
    }
  }
  const initial = l.prefs.start === '攻略中心' && !window.api?.guideUrl ? '总览' : l.prefs.start;
  const [notice, setNotice] = useState('');
  const handled = useRef('');

  const [page, setPage] = useState<(typeof tabs)[number]>(initial);
  const [panel, setPanel] = useState(''),
    [drawer, setDrawer] = useState(false);
  const [filters, setFilters] = useState(blank),
    [query, setQuery] = useState('');
  const [selected, setSelected] = useState(''),
    [examples, setExamples] = useState<Match[] | null>(null);
  const [detail, setDetail] = useState<MatchReview>(),
    [error, setError] = useState(''),
    [playError, setPlayError] = useState('');
  const main = useRef<HTMLElement>(null);
  const { matches, loading, done, failed } = useHistory(records, rescan);
  const [guide, setGuide] = useState<{ file?: string } | undefined>(initial === '攻略中心' ? {} : undefined);
  const showGuide = useCallback((request: { file?: string }) => {
    setGuide(request);
    setPage('攻略中心');
    setDrawer(false);
    setPanel('');
  }, []);
  useEffect(() => {
    if (guideRequest) {
      if (guideRequest.file) setExamples(null);
      showGuide(guideRequest);
    }
  }, [guideRequest, showGuide]);
  const all = useMemo(() => {
    if (examples) return examples;
    if (scope === 'old') return withOfficial([], legacy);
    if (scope === 'legacy') return loading ? matches : withOfficial(matches, legacy);
    if (!cloud || scope === 'local') return matches;
    if (scope === 'cloud') return withOfficial([], cloud.recent);
    // Hold back unpaired summaries while their corresponding files are being indexed.
    return loading ? matches : withOfficial(matches, cloud.recent);
  }, [examples, matches, scope, cloud, loading, legacy]);
  useEffect(() => {
    if (!cloud) setScope((prev) => (prev === 'both' || prev === 'cloud' ? 'local' : prev));
  }, [cloud]);

  const filtered = useMemo(
    () =>
      all.filter(
        (m) =>
          (!filters.mode || m.mode === filters.mode) &&
          (!filters.difficulty || m.difficulty === filters.difficulty) &&
          (!filters.strategy || m.strategy === filters.strategy),
      ),
    [all, filters],
  );
  const counted = useMemo(() => filtered.filter((m) => !m.unavailable), [filtered]);
  const shown = useMemo(() => filtered.filter((m) => matchesQuery(m, query)), [filtered, query]);
  const record = shown.find((m) => m.id === selected) ?? shown[0];
  const file = record?.file;
  const info = records.find((r) => r.file === file);
  const visit = useCallback((id: string) => {
    setSelected(id);
    setQuery('');
    setPage('对局');
    setDrawer(false);
  }, []);
  function openNew(file: string) {
    setExamples(null);
    setScope('local');
    setFilters(blank);
    setNotice('');
    visit(file);
  }
  const canOpen = useRef(false);
  canOpen.current = active && page === '总览' && !examples && !panel && l.live?.phase !== 'playing';
  useEffect(() => {
    if (!saved) return;
    const rec = records.find((r) => r.file.split(/[\\/]/).pop() === saved.name);
    if (!rec) return;
    const id = rec.file + ':' + rec.mtimeMs;
    if (handled.current === id) return;
    handled.current = id;
    if (l.prefs.afterMatch === 'quiet') return;
    setNotice(rec.file);
    if (l.prefs.afterMatch === 'open' && saved.continuing && canOpen.current) {
      void window
        .api!.showResult(rec.file)
        .then((ok) => {
          if (ok && handled.current === id && canOpen.current) openNew(rec.file);
        })
        .catch(() => {});
    }
  }, [saved, records]);
  const filter = useCallback(
    (strategy: string) => setFilters((f) => ({ ...f, strategy: f.strategy === strategy ? '' : strategy })),
    [],
  );
  const guideVisible = page === '攻略中心' && !examples;
  const open = page === '对局';
  const [visited, setVisited] = useState(false);
  useEffect(() => {
    if (open) {
      setVisited(true);
      if (record && selected !== record.id) setSelected(record.id);
    }
  }, [open, record?.id, selected]);
  useEffect(() => {
    if (!visited) return;
    setDetail(undefined);
    setError('');
    setPlayError('');
    if (!file) return;
    let current = true;
    const delayed = window.setTimeout(() => {
      window
        .api!.analyzeRecord(file)
        .then((v) => {
          if (current) setDetail(v);
        })
        .catch(() => {
          if (current) setError('无法分析该记录，请检查文件是否完整。');
        });
    }, 70);
    return () => {
      window.clearTimeout(delayed);
      current = false;
    };
  }, [file, info?.size, info?.mtimeMs, visited]);
  const lastViewed = useRef('');
  useEffect(() => {
    if (open && record && record.id !== lastViewed.current) {
      lastViewed.current = record.id;
      main.current?.scrollTo(0, 0);
    }
  }, [record?.id, open]);
  useEffect(() => {
    if (!panel && !drawer) return;
    const close = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPanel('');
        setDrawer(false);
      }
    };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [panel, drawer]);
  useEffect(() => {
    if (!active) setPanel('');
  }, [active]);
  async function toggleExamples() {
    const next = examples ? null : (await import('./demo')).examples;
    setScope('local');
    setFilters(blank);
    setSelected('');
    setQuery('');
    setExamples(next);
    setPanel('');
    setPage('总览');
  }
  const wr = rate(shown);
  const count = Object.values(filters).filter(Boolean).length + Number(scope !== 'local' && !examples);
  const status =
    l.live?.phase === 'error'
      ? '启动失败'
      : l.listening
        ? l.live?.phase === 'playing'
          ? '对局中'
          : '等待开局'
        : l.overlayStatus?.attached
          ? '跟随中'
          : '未启动';
  const empty = (
    <div class="empty-state">
      <h2>{all.length ? '没有符合筛选的对局' : '暂无本地对局'}</h2>
      <p>
        {all.length
          ? '清除筛选或调整搜索条件后再试。'
          : '在实时伴侣中选择游戏窗口并开始使用。对局保存后，可在「对局」中查看回放。'}
      </p>
      {all.length ? (
        <button
          class="btn-ghost"
          onClick={() => {
            setFilters(blank);
            setQuery('');
          }}
        >
          重置筛选
        </button>
      ) : (
        <button
          class="btn-accent"
          onClick={(e) => {
            e.stopPropagation();
            setPanel('quick');
          }}
        >
          打开实时伴侣
        </button>
      )}
    </div>
  );
  return (
    <div class={'career' + (l.prefs.motion ? '' : ' reduce-motion')} hidden={!active}>
      <div
        class="app-root"
        onClick={(e) => {
          if (!(e.target as Element).closest('.popover')) setPanel('');
        }}
      >
        <header class="topbar">
          <div class="topbar-left">
            <a class="topbar-brand" onClick={() => setPage('总览')}>
              <span class="brand-mark brand-mark-sm">卫</span>
              <b class="brand-title">卫戍协议复盘</b>
            </a>
            <nav class="top-nav">
              {tabs
                .filter((tab) => tab !== '攻略中心' || l.devFeatures)
                .map((tab) => (
                  <button
                    data-tab={tab}
                    class={'nav-tab ' + (page === tab ? 'active' : '')}
                    onClick={() => {
                      if (tab === '攻略中心' && !examples && !guide) showGuide({ file });
                      else setPage(tab);
                      setDrawer(false);
                    }}
                  >
                    {tab}
                  </button>
                ))}
            </nav>
          </div>
          <div class="topbar-right">
            {l.devFeatures && (
              <button class={examples ? 'btn-accent' : 'btn-ghost'} data-demo onClick={toggleExamples}>
                {examples ? '演示数据 · 返回本地' : '演示预览'}
              </button>
            )}
            {(open || page === '总览') && (
              <div class="gf-wrap popover">
                <button class="gf-trigger" onClick={() => setPanel(panel === 'filter' ? '' : 'filter')}>
                  全局筛选 {count > 0 && <span class="gf-badge">{count}</span>} ﹀
                </button>
                {panel === 'filter' && (
                  <div class="gf-menu">
                    {(cloud || legacy.length > 0) && !examples && (
                      <div class="gf-field">
                        <label class="gf-label">数据来源</label>
                        <select
                          class="gf-select"
                          data-source
                          value={scope}
                          onChange={(e) => {
                            setScope(e.currentTarget.value);
                            setFilters(blank);
                            setQuery('');
                          }}
                        >
                          <option value="local">本地记录</option>
                          {cloud && (
                            <>
                              <option value="cloud">森空岛结算</option>
                              <option value="both">本地 + 森空岛</option>
                            </>
                          )}
                          {legacy.length > 0 && (
                            <>
                              <option value="old">旧版档案</option>
                              <option value="legacy">本地 + 旧版档案</option>
                            </>
                          )}
                        </select>
                      </div>
                    )}
                    <div class="gf-field">
                      <label class="gf-label">模式</label>
                      <div class="segmented">
                        {['', '联机', '单人'].map((mode) => (
                          <button
                            class={mode === filters.mode ? 'active' : ''}
                            onClick={() => setFilters({ ...filters, mode })}
                          >
                            {mode || '全部'}
                          </button>
                        ))}
                      </div>
                    </div>
                    {(['difficulty', 'strategy'] as const).map((k, i) => (
                      <div class="gf-field">
                        <label class="gf-label">{i ? '策略' : '难度'}</label>
                        <select
                          class="gf-select"
                          value={filters[k]}
                          onChange={(e) => setFilters({ ...filters, [k]: e.currentTarget.value })}
                        >
                          <option value="">全部</option>
                          {[...new Set(all.map((m) => m[k]).filter(Boolean))].map((s) => (
                            <option>{s}</option>
                          ))}
                        </select>
                      </div>
                    ))}
                    <div class="gf-footer">
                      <button class="btn-ghost" onClick={() => setFilters(blank)}>
                        重置筛选
                      </button>
                      <button class="btn-accent" onClick={() => setPanel('')}>
                        完成
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
            <div class="gf-wrap popover">
              <button class="skland-pill" onClick={() => setPanel(panel === 'quick' ? '' : 'quick')}>
                <i class="skland-dot" style={{ background: l.listening ? 'var(--win)' : 'var(--muted)' }} />
                实时伴侣 · {status} ﹀
              </button>
              {panel === 'quick' && (
                <div class="gf-menu quick">
                  <Companion {...l} quick />
                </div>
              )}
            </div>
          </div>
        </header>
        <div class="app-body" style={{ zoom: page === '攻略中心' ? 1 : l.prefs.scale / 100 }}>
          {notice && records.some((r) => r.file === notice) && (
            <div class="notice" role="status">
              {saved?.continuing ? '新对局已保存' : '停止监听时已保存记录'}
              <button class="btn-accent" onClick={() => openNew(notice)}>
                查看复盘
              </button>
              <button class="btn-ghost" onClick={() => setNotice('')}>
                忽略
              </button>
            </div>
          )}
          <section class="view-pane overview-pane" hidden={page !== '总览'}>
            {!loading && !examples && counted.length > 0 && filtered.length > counted.length && (
              <div class="index-note">{filtered.length - counted.length} 份记录未能分析，已从统计中排除</div>
            )}
            {loading && !examples && (
              <div class="index-note">
                后台分析中 · {done} / {records.length}
              </div>
            )}
            {failed && !examples && (
              <div class="index-note">
                统计读取失败{' '}
                <button class="btn-ghost" onClick={l.rebuild}>
                  重试
                </button>
              </div>
            )}
            {counted.length ? (
              <Overview
                legacy={old && !examples}
                cloud={!examples && !old && scope !== 'local' ? cloud : null}
                mixed={scope === 'both' || scope === 'legacy'}
                rows={counted}
                open={visit}
                filter={filter}
              />
            ) : filtered.length ? (
              <div class="empty-state">
                <h2>{filtered.length} 份本地回放</h2>
                <p>{loading ? '正在分析记录…' : '未能读取统计摘要。'}</p>
                <button class="btn-accent" onClick={() => setPage('对局')}>
                  查看对局
                </button>
              </div>
            ) : (
              empty
            )}
          </section>
          <section class="view-pane matches-pane" hidden={!open}>
            {drawer && <div class="shade" onClick={() => setDrawer(false)} />}
            <aside class={'sidebar ' + (drawer ? 'expanded' : '')}>
              <div class="filters">
                <div class="search-box">
                  <svg viewBox="0 0 24 24">
                    <circle cx="11" cy="11" r="7" />
                    <path d="m20 20-3.5-3.5" />
                  </svg>
                  <input
                    placeholder="搜索策略、阵容、盟约或文件名"
                    value={query}
                    onInput={(e) => setQuery(e.currentTarget.value)}
                  />
                </div>
              </div>
              <div class="list-header">
                <span class="list-header-title">
                  共 <b>{shown.length}</b> 局 · 胜率 <b>{wr.text}</b>
                </span>
                <span class="count">
                  {wr.wins}胜 {wr.losses}负
                </span>
              </div>
              <div class="match-list">
                {shown.map((m, i) => (
                  <>
                    {shown[i - 1]?.date.slice(0, 10) !== m.date.slice(0, 10) && (
                      <div class="match-date-group">
                        <span class="match-date-label">{m.date.slice(0, 10)}</span>
                      </div>
                    )}
                    <button
                      data-record={m.file}
                      title={
                        m.file
                          ? m.file.split(/[\\/]/).pop() +
                            (m.fileSize ? ' · ' + (m.fileSize / 1048576).toFixed(2) + ' MB' : '') +
                            ' · 双击回放，右键管理记录'
                          : undefined
                      }
                      class={'match-item ' + m.result + (record === m ? ' active' : '')}
                      onClick={() => {
                        setSelected(m.id);
                        setDrawer(false);
                      }}
                      onDblClick={() => {
                        if (m.file)
                          void onReplay(m.file, 0).catch(() => setPlayError('回放打开失败，请检查记录文件。'));
                      }}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        if (m.file) void window.api?.recordContextMenu(m.file);
                      }}
                    >
                      <div class="match-card-main">
                        <Strategy name={m.strategy} />
                        <div class="match-card-body">
                          <div class="match-row-top">
                            <div class="match-title">{m.strategy}</div>
                            <div class="match-right-status">
                              <span class={'match-result ' + m.result}>
                                {m.interrupted ? '中断保存' : resultText[m.result]}
                              </span>
                              <span class="match-round num">R{m.max || '—'}</span>
                            </div>
                          </div>
                          <div class="match-meta">
                            {[m.mode, m.difficulty, m.date.slice(5)].filter(Boolean).map((n) => (
                              <span class="match-meta-item">{n}</span>
                            ))}
                          </div>
                        </div>
                      </div>
                      <div class="match-row-covs">
                        <div class="match-cov-icons">
                          {m.bonds.slice(0, 4).map((b) => (
                            <BondIcon bond={b} />
                          ))}
                          {m.bonds.length > 4 && <span class="match-cov-more">+{m.bonds.length - 4}</span>}
                        </div>
                        <span class={'tag ' + (examples ? 'tag-warn' : 'ok')}>
                          {examples
                            ? '演示'
                            : m.official
                              ? m.file
                                ? '双来源'
                                : m.official.legacy
                                  ? '旧版'
                                  : '森空岛'
                              : m.unavailable && !loading
                                ? '待检查'
                                : '抓包'}
                        </span>
                      </div>
                    </button>
                  </>
                ))}
              </div>
            </aside>
            <main ref={main} class="main-panel">
              <button class="btn-ghost choose" onClick={() => setDrawer(true)}>
                选择对局
              </button>
              {record && (open || visited) ? (
                <Detail
                  key={record.id}
                  match={record}
                  review={detail?.meta.file === file ? detail : undefined}
                  error={error || playError}
                  dev={l.devFeatures}
                  guide={() => file && showGuide({ file })}
                  replay={(ms) => {
                    if (file) void onReplay(file, ms).catch(() => setPlayError('回放打开失败，请检查记录文件。'));
                  }}
                />
              ) : (
                empty
              )}
            </main>
          </section>
          {guide && l.devFeatures && (
            <GuidePage request={guide} records={records} active={active && guideVisible} />
          )}
          {examples && page === '攻略中心' && (
            <div class="empty-state">
              <h2>请使用本地对局制作攻略</h2>
              <p>演示数据没有关联的记录文件，无法编辑或导出攻略。</p>
              <button
                class="btn-accent"
                onClick={async () => {
                  await toggleExamples();
                  showGuide(guide ?? {});
                }}
              >
                返回本地并打开攻略中心
              </button>
            </div>
          )}
          <section class="view-pane settings-pane" hidden={page !== '设置'}>
            <div class="settings-container">
              <div class="settings-page-head">
                <h1>设置</h1>
                <span class="settings-page-note">
                  {examples ? '演示期间的设置也会保存到本机' : '抓包方式与显示偏好自动保存'}
                </span>
              </div>
              <Companion {...l} />
              <div class="companion account">
                <section class="card settings-card">
                  <div class="settings-card-head">
                    <h2>旧版复盘档案</h2>
                  </div>
                  <Row
                    title={legacy.length ? '已连接 ' + legacy.length + ' 局' : '只读打开旧版数据库'}
                    hint="选择 stronghold_stats.db，临时合并查看结算概要与阵容。忽略演示对局，关闭程序后断开。"
                  >
                    <button class="btn-ghost" data-legacy onClick={attach}>
                      选择数据库
                    </button>
                    {legacy.length > 0 && (
                      <button
                        class="btn-ghost"
                        onClick={() => {
                          setLegacy([]);
                          setLegacyError('');
                          if (old) {
                            setScope('local');
                            setFilters(blank);
                            setQuery('');
                          }
                        }}
                      >
                        断开
                      </button>
                    )}
                  </Row>
                  {legacyError && <p class="st-live-msg is-err">{legacyError}</p>}
                </section>
              </div>
              {l.devFeatures && <Account active={active && page === '设置'} update={setCloud} />}
              {loading && (
                <p class="index-note">
                  重建统计中 · {done} / {records.length}
                </p>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
