import { useEffect, useState } from 'preact/hooks';
import type { SklandAutoResult, SklandStatus, SklandGarrisonSummary } from '../../../src/main/skland';
import { Row, Toggle } from './Companion';

declare global {
  interface Window {
    reviewApi?: {
      sklandStatus: () => Promise<SklandStatus>;
      sklandSaveAuth: (cred: string, uid?: string) => Promise<SklandStatus>;
      sklandFetch: (season?: string) => Promise<SklandGarrisonSummary>;
      sklandClearAuth: () => Promise<SklandStatus>;
      onSklandAuto: (cb: (result: SklandAutoResult) => void) => () => void;
    };
  }
}
export function Account({
  active,
  autoSync,
  setAutoSync,
  update,
}: {
  active: boolean;
  autoSync: boolean;
  setAutoSync: (on: boolean) => void;
  update: (s: SklandGarrisonSummary | null) => void;
}) {
  const [cred, setCred] = useState(''),
    [uid, setUid] = useState(''),
    [season, setSeason] = useState('');
  const [status, setStatus] = useState<SklandStatus>();
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState('');
  const api = window.reviewApi!;
  function apply(next: SklandStatus) {
    setStatus(next);
    update(next.cached);
  }
  useEffect(() => {
    let alive = true;
    void api
      .sklandStatus()
      .then((s) => {
        if (alive) apply(s);
      })
      .catch(() => {
        if (alive) setMessage('未能读取本机配置。');
      });
    return () => {
      alive = false;
    };
  }, [active]);
  useEffect(
    () =>
      api.onSklandAuto((r) => {
        const at = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        if (r.state === 'failed') return setMessage(at + ' 自动同步失败，可手动重试。若一直失败，请重新保存凭证。');
        setStatus((s) => s && { ...s, cached: r.summary });
        update(r.summary);
        setMessage(
          r.state === 'done'
            ? at + ' 已自动同步，本机累计 ' + r.summary.recent.length + ' 局。'
            : at + ' 已自动同步，但森空岛还没有刚结束的这一局，可稍后手动同步。',
        );
      }),
    [],
  );
  async function run(action: 'save' | 'fetch' | 'clear') {
    if (busy || (action === 'clear' && !confirm('清除本机森空岛凭证？已同步的历史战绩会保留在本机，重新绑定同一角色后继续显示。'))) return;
    setBusy(true);
    setMessage('');
    try {
      if (action === 'save') {
        apply(await api.sklandSaveAuth(cred, uid.trim()));
        setCred('');
        setUid('');
        setMessage('角色已保存，可以同步战绩。');
      } else if (action === 'fetch') {
        const data = await api.sklandFetch(season.trim());
        apply({ ...status!, cached: data });
        setMessage(
          data.synced == null
            ? '已同步 ' + data.recent.length + ' 局。'
            : '本次同步 ' + data.synced + ' 局，新增 ' + (data.added ?? 0) + ' 局，本机累计 ' + data.recent.length + ' 局。',
        );
      } else {
        apply(await api.sklandClearAuth());
        setCred('');
        setUid('');
        setMessage('已清除。');
      }
    } catch {
      setMessage('操作失败，请核对凭证、角色、赛季和网络连接。');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div class="companion account">
      <section class="card settings-card">
        <div class="settings-card-head">
          <h2>森空岛</h2>
          <span class="setting-desc">{status?.configured ? status.nickName + ' · ' + status.uid : '未配置'}</span>
        </div>
        <Row title="绑定角色" hint="凭证按原版方式明文保存在本机用户目录，请勿分享。UID 留空使用默认角色。">
          <input
            class="st-input"
            type="password"
            autoComplete="off"
            placeholder="森空岛 cred"
            value={cred}
            onInput={(e) => setCred(e.currentTarget.value)}
          />
          <input
            class="st-input"
            placeholder="UID（选填）"
            value={uid}
            onInput={(e) => setUid(e.currentTarget.value)}
          />
          <button class="btn-ghost" disabled={!cred.trim() || busy} onClick={() => run('save')}>
            保存角色
          </button>
        </Row>
        <Row
          title="同步战绩"
          hint={
            status?.cached
              ? status.cached.seasonName +
                ' · 本机累计 ' +
                status.cached.recent.length +
                ' 局 · ' +
                new Date(status.cached.fetchedAt).toLocaleString()
              : '森空岛每次最多返回最近 100 局，同步过的对局会一直保存在本机。'
          }
        >
          <input
            class="st-input"
            value={season}
            placeholder="赛季 ID（默认当前）"
            onInput={(e) => setSeason(e.currentTarget.value)}
          />
          <button class="btn-accent" disabled={!status?.configured || busy} onClick={() => run('fetch')}>
            同步
          </button>
          <button class="btn-ghost" disabled={!status?.configured || busy} onClick={() => run('clear')}>
            清除
          </button>
        </Row>
        <Row
          title="对局结束后自动同步"
          hint={
            status?.configured
              ? '实时伴侣运行时，每局结束约 20 秒后联网同步，查不到这一局会再试两次'
              : '需要先保存角色。开启后只在实时伴侣记录到对局结束时联网'
          }
        >
          <Toggle label="对局结束后自动同步" checked={autoSync} change={setAutoSync} />
        </Row>
        {(busy || message) && (
          <div role="status" class="st-live-msg">
            {busy ? '处理中…' : message}
          </div>
        )}
      </section>
    </div>
  );
}
