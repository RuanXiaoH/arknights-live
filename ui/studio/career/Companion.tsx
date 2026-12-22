import type { ComponentChildren } from 'preact';
import type { LiveStatus, OverlayPreferences, OverlayRuntimeStatus } from '@shared/types';
import type { SimPreferences } from '../../../src/main/sim-service';
import type { VideoPreferences, VideoPresetId } from '../../../src/live/video-prefs';
import type { AppInfo, CaptureBackend, LiveWindowsResult, NicItem } from '../types';

import type { StudioPrefs } from '../../../src/main/studio-prefs';
export interface CompanionProps {
  prefs: StudioPrefs;
  prefError: string;
  actionError: string;
  update: (patch: Partial<StudioPrefs>) => void;
  rebuild: () => void;
  quick?: boolean;
  appInfo: AppInfo | null;
  devFeatures: boolean;
  liveWinData: LiveWindowsResult | null;
  selectedHwnd: string;
  onSelectHwnd: (hwnd: string) => void;
  captureBackend: CaptureBackend;
  onSelectCaptureBackend: (backend: CaptureBackend) => void;
  interfaces: NicItem[];
  selectedIfName: string;
  onSelectIfName: (val: string) => void;
  onRefreshLiveSources: () => void;
  listening: boolean;
  live: LiveStatus | null;
  onSwitchLive: () => void;
  onLiveStart: () => void;
  onLiveStop: () => void;
  onMinimizeToTray: () => void;
  onOpenNpcap: () => void;
  onOpenVideoDir: () => void;
  onOpenAppDir: () => void;
  onOpenDataDir: () => void;
  onOpenLogsDir: () => void;
  overlayStatus: OverlayRuntimeStatus | null;
  overlayPrefs: OverlayPreferences | null;
  onOverlayPreview: () => void;
  onOverlayPrefsPatch: (patch: Partial<OverlayPreferences>) => void;
  videoPrefs: VideoPreferences | null;
  onVideoPrefsPatch: (patch: Partial<VideoPreferences>) => void;
  simPrefs: SimPreferences | null;
  onSimPrefsPatch: (patch: Partial<SimPreferences>) => void;
  devMode: boolean;
  onToggleDevMode: (on: boolean) => void;
}

export function Row({ title, hint, children }: { title: string; hint?: string; children: ComponentChildren }) {
  return (
    <div class="setting-row">
      <div class="setting-info">
        <span class="setting-title">{title}</span>
        {hint && <span class="setting-desc">{hint}</span>}
      </div>
      <div class="setting-control">{children}</div>
    </div>
  );
}

export function Toggle({
  label,
  checked,
  change,
}: {
  label: string;
  checked: boolean;
  change: (value: boolean) => void;
}) {
  return (
    <label class="hud-switch">
      <input
        aria-label={label}
        type="checkbox"
        checked={checked}
        onChange={(e) => change(e.currentTarget.checked)}
      />
      <span class="hud-switch-track" />
    </label>
  );
}

function formatNicLabel(nic: NicItem): string {
  const friendly = (nic.desc || '').trim() || nic.name;
  return `${nic.recommended ? '★ ' : ''}${friendly}${nic.ip ? ` (${nic.ip})` : ''}${nic.virtual ? ' [虚拟]' : ''}`;
}

export function Companion(props: CompanionProps) {
  const {
    prefs,
    update,
    appInfo,
    devFeatures,
    quick,
    liveWinData,
    selectedHwnd,
    onSelectHwnd,
    captureBackend,
    onSelectCaptureBackend,
    interfaces,
    selectedIfName,
    onSelectIfName,
    onRefreshLiveSources,
    listening,
    live,
    onSwitchLive,
    onLiveStart,
    onLiveStop,
    onMinimizeToTray,
    onOpenNpcap,
    onOpenVideoDir,
    onOpenAppDir,
    onOpenLogsDir,
    overlayStatus,
    overlayPrefs,
    onOverlayPreview,
    onOverlayPrefsPatch,
    videoPrefs,
    onVideoPrefsPatch,
    simPrefs,
    onSimPrefsPatch,
  } = props;

  const windows = liveWinData?.windows ?? [];
  const npcapReady = liveWinData?.npcapReady ?? true;
  const etwReady = liveWinData?.etwReady ?? false;
  const etwMissing = liveWinData != null && !etwReady;
  const capturerReady = liveWinData?.capturerReady ?? true;
  const npcapMissing = liveWinData != null && liveWinData.npcapReady === false;
  const etwListActive = interfaces.length > 0 && interfaces.every((n) => n.backend === 'etw');
  const usingNativeEtw =
    captureBackend === 'etw' || (captureBackend === 'auto' && ((npcapMissing && etwReady) || etwListActive));
  const captureBlocked =
    liveWinData != null &&
    (!liveWinData.canCapture ||
      (captureBackend === 'npcap' && (!npcapReady || !capturerReady)) ||
      (captureBackend === 'etw' && !etwReady));
  const assetsIncomplete = Boolean(appInfo?.assetsHealth && !appInfo.assetsHealth.ok);
  const hasFfmpeg = liveWinData?.encoder !== 'mjpeg-avi';
  const overlayRunning = Boolean(overlayStatus && overlayStatus.mode !== 'idle');
  const overlayAttached = Boolean(overlayStatus?.attached);
  const activeCompanion = listening || overlayRunning;
  const panelOpacity = overlayPrefs?.panelOpacity ?? null;

  const isLiveError = live?.phase === 'error';
  const isLiveWaitingAuth =
    listening &&
    live?.phase === 'starting' &&
    Boolean(live?.message && /(?:管理员授权|用户账户控制|盾牌|启动较慢)/.test(live.message));
  const isLiveProxyWarn =
    listening &&
    live?.phase === 'waiting' &&
    Boolean(live?.message && /(?:回环抓包未就绪|未识别到卫戍明文协议|暂未捕获对局数据)/.test(live.message));

  const statusBadge = listening
    ? live?.phase === 'playing'
      ? { text: `对局中 · ${live.frames} 帧`, cls: 'is-live' }
      : isLiveError
        ? { text: '启动异常', cls: 'is-err' }
        : overlayAttached
          ? { text: '跟随中 · 等待开局', cls: 'is-live' }
          : { text: '等待游戏与开局', cls: 'is-warn' }
    : overlayAttached
      ? { text: overlayStatus?.targetTitle?.includes('预览') ? '预览中' : '悬浮跟随中', cls: 'is-cyan' }
      : isLiveError
        ? { text: '启动失败', cls: 'is-err' }
        : { text: '未启动', cls: '' };

  return (
    <div class="companion">
      <section class="card settings-card">
        <div class="settings-card-head">
          <h2>实时伴侣</h2>
          <span class={`st-pill ${statusBadge.cls}`}>{statusBadge.text}</span>
        </div>
        <Row title="游戏窗口">
          <select
            class="st-select"
            value={selectedHwnd}
            disabled={listening}
            onChange={(e) => onSelectHwnd((e.target as HTMLSelectElement).value)}
            title="选择明日方舟游戏窗口"
          >
            <option value="">自动识别游戏窗口</option>
            {windows.map((w) => (
              <option key={w.hwnd} value={w.hwnd}>
                {w.title}
              </option>
            ))}
          </select>
          <button
            class="st-btn sm"
            disabled={listening}
            onClick={onRefreshLiveSources}
            title="刷新游戏窗口与网卡列表"
          >
            ↻
          </button>
        </Row>
        <Row title="抓包方式与网卡" hint="自动模式优先使用 Npcap，其次使用原生免驱动">
          <select
            class="st-select"
            style={{ width: '112px', flex: '0 0 auto' }}
            value={captureBackend}
            disabled={listening}
            onChange={(e) => onSelectCaptureBackend((e.target as HTMLSelectElement).value as CaptureBackend)}
            title="抓包方式：自动（有 Npcap 优先用 Npcap，无 Npcap 自动走 Windows 原生免驱动）"
          >
            <option value="auto">自动抓包</option>
            <option value="npcap">{npcapReady ? 'Npcap 驱动' : 'Npcap (未装)'}</option>
            <option value="etw" disabled={etwMissing}>
              {etwMissing ? '免驱 (不可用)' : '免驱原生'}
            </option>
          </select>
          <select
            class="st-select"
            value={selectedIfName}
            disabled={listening}
            onChange={(e) => onSelectIfName((e.target as HTMLSelectElement).value)}
            title={
              usingNativeEtw ? 'Windows 原生免驱动默认监听全部网卡，也可限定单张网卡' : '选择用于监听对局的网卡'
            }
          >
            {!interfaces.some((n) => n.name === 'etw:all') && (
              <option value="">{usingNativeEtw ? '全部网卡（推荐）' : '自动选择推荐网卡'}</option>
            )}
            {interfaces.map((nic) => (
              <option key={`${nic.backend ?? 'npcap'}-${nic.index}-${nic.name}`} value={nic.name} title={nic.name}>
                {formatNicLabel(nic)}
              </option>
            ))}
          </select>
        </Row>

        {!capturerReady && (
          <div class="st-npcap" role="alert">
            <div>未检测到内置抓包组件（bin/ak-cap.exe），可能被安全软件误隔离或解压不完整。</div>
            <div class="st-row-wrap">
              <button class="st-btn sm" onClick={onOpenAppDir}>
                打开程序目录 ↗
              </button>
              <button class="st-btn sm" onClick={onOpenLogsDir}>
                打开日志 ↗
              </button>
            </div>
          </div>
        )}

        {capturerReady && etwMissing && captureBackend === 'etw' && !npcapMissing && (
          <div class="st-npcap">
            <div>当前系统缺少原生免驱动抓包组件（ndiscap.sys），请切回自动或 Npcap 模式。</div>
            <div class="st-row-wrap">
              <button class="st-btn primary sm" onClick={() => onSelectCaptureBackend('auto')}>
                切回自动抓包
              </button>
            </div>
          </div>
        )}

        {capturerReady && npcapMissing && etwReady && captureBackend !== 'npcap' && (
          <div class="st-npcap is-info">
            <div>未安装 Npcap，已自动启用 Windows 原生免驱动抓包，可直接开始使用。</div>
            <div class="st-row-wrap">
              <button class="st-link" style={{ color: '#7dd3fc' }} onClick={onOpenNpcap}>
                可选安装 Npcap（降低极高带宽负载）↗
              </button>
            </div>
          </div>
        )}

        {capturerReady && npcapMissing && (!etwReady || captureBackend === 'npcap') && (
          <div class="st-npcap">
            <div>
              {etwReady
                ? '当前手动指定了 Npcap 模式，但本机未检测到 Npcap 驱动。可直接改用免驱动抓包或安装 Npcap。'
                : '未检测到 Npcap 驱动且系统原生抓包组件不可用，请安装 Npcap 后重试。'}
            </div>
            <div class="st-row-wrap">
              {etwReady && (
                <button class="st-btn primary sm" onClick={() => onSelectCaptureBackend('etw')}>
                  切回免驱动抓包
                </button>
              )}
              <button class="st-btn sm" onClick={onOpenNpcap}>
                前往下载 Npcap ↗
              </button>
            </div>
          </div>
        )}

        {assetsIncomplete && (
          <div class="st-npcap" role="alert">
            <div>
              未检测到完整图片素材（resources/assets
              {appInfo?.assetsHealth?.missingDirs?.length
                ? ` 缺少 ${appInfo.assetsHealth.missingDirs.join('、')}`
                : ''}
              ），敌情与干员头像将无法显示。若刚用增量补丁升级，请保留完整包的 resources/assets
              目录后再合并覆盖补丁。
            </div>
            <div class="st-row-wrap">
              <button class="st-btn sm" onClick={onOpenAppDir}>
                打开程序目录 ↗
              </button>
              <button class="st-btn sm" onClick={onOpenLogsDir}>
                打开日志 ↗
              </button>
            </div>
          </div>
        )}

        <div class="st-row live-actions">
          {!activeCompanion ? (
            <button
              class="st-btn primary grow"
              onClick={onLiveStart}
              disabled={captureBlocked}
              title="启动对局监听并自动跟随游戏画面"
            >
              ▶ 开始使用
            </button>
          ) : (
            <>
              {listening && (
                <button class="st-btn primary" onClick={onSwitchLive}>
                  查看实时画面
                </button>
              )}
              <button class="st-btn danger grow" onClick={onLiveStop}>
                ■ 停止使用
              </button>
              <button class="st-btn cyan" onClick={onMinimizeToTray} title="将主面板收到右下角系统托盘小图标">
                收进托盘
              </button>
            </>
          )}
        </div>

        {props.actionError && (
          <p role="alert" class="st-live-msg is-err">
            {props.actionError}
          </p>
        )}
        {live?.message && (
          <div
            class={`st-live-msg ${isLiveError ? 'is-err' : isLiveWaitingAuth || isLiveProxyWarn ? 'is-warn' : ''}`}
            role={isLiveError ? 'alert' : undefined}
          >
            {live.message}
            {live.video?.file ? ' · 录像中' : ''}
            {(isLiveError || isLiveProxyWarn) && (
              <>
                {' '}
                <button
                  class="st-link"
                  style={{ color: isLiveError ? '#fecaca' : '#fde68a', textDecoration: 'underline' }}
                  onClick={onOpenLogsDir}
                  title="打开运行日志目录，便于发回日志排查问题"
                >
                  打开日志 ↗
                </button>
              </>
            )}
          </div>
        )}
      </section>

      {!quick && (
        <>
          <section class="card settings-card">
            <div class="settings-card-head">
              <h2>自动启动</h2>
            </div>
            <Row
              title="检测到游戏时自动开始"
              hint="自动识别游戏窗口，手动停止后本次不会重启。可能出现系统授权提示"
            >
              <Toggle
                label="检测到游戏时自动开始"
                checked={prefs.autoStart}
                change={(autoStart) => update({ autoStart })}
              />
            </Row>
            <Row title="监听成功后收进托盘">
              <Toggle
                label="监听成功后收进托盘"
                checked={prefs.hideOnStart}
                change={(hideOnStart) => update({ hideOnStart })}
              />
            </Row>
          </section>
          <section class="card settings-card">
            <div class="settings-card-head">
              <h2>悬浮显示</h2>
              {devFeatures && (
                <button class="btn-ghost" onClick={onOverlayPreview}>
                  预览悬浮窗
                </button>
              )}
            </div>
            <Row title="窗口化外侧栏" hint="游戏窗口旁显示对局信息，全屏时使用顶栏">
              <Toggle
                label="窗口化外侧栏"
                checked={overlayPrefs?.railEnabled ?? true}
                change={(railEnabled) => onOverlayPrefsPatch({ railEnabled })}
              />
            </Row>
            <Row title="悬浮窗不透明度" hint="100% 完全不透明，0% 只留文字、图标和边框。默认由各面板自行决定">
              {panelOpacity != null && (
                <button class="btn-ghost" onClick={() => onOverlayPrefsPatch({ panelOpacity: null })}>
                  恢复默认
                </button>
              )}
              <span class="num opacity-value">{panelOpacity == null ? '默认' : Math.round(panelOpacity * 100) + '%'}</span>
              <input
                type="range"
                aria-label="悬浮窗不透明度"
                min={0}
                max={100}
                step={5}
                value={Math.round((panelOpacity ?? 0.85) * 100)}
                onInput={(e) => onOverlayPrefsPatch({ panelOpacity: Number(e.currentTarget.value) / 100 })}
              />
            </Row>
            <Row
              title="布局与棋盘校准"
              hint={overlayAttached ? '请在游戏画面上完成调整' : '跟随游戏或预览时可调整位置与校准棋盘'}
            >
              <button
                class="btn-ghost"
                disabled={!overlayAttached}
                onClick={() => void window.api?.overlayToggleUnlock()}
              >
                {overlayStatus?.unlocked ? '锁定布局' : '调整布局'}
              </button>
              <button
                class="btn-ghost"
                disabled={!overlayAttached}
                onClick={() => void window.api?.overlaySetCalibrating(!overlayStatus?.calibrating)}
              >
                {overlayStatus?.calibrating ? '结束校准' : '校准棋盘'}
              </button>
              <button
                class="btn-ghost"
                onClick={() => {
                  if (window.confirm('重置悬浮组件位置和棋盘校准，并重新显示已隐藏的组件？'))
                    void window.api?.overlayLayoutReset();
                }}
              >
                重置布局
              </button>
            </Row>
          </section>
          <section class="card settings-card">
            <div class="settings-card-head">
              <h2>战前推演</h2>
            </div>
            <Row title="启用战前推演" hint="在战斗开始前模拟本轮战况">
              <Toggle
                label="启用战前推演"
                checked={simPrefs?.enabled ?? true}
                change={(enabled) => onSimPrefsPatch({ enabled })}
              />
            </Row>
            <Row title="推演次数" hint="次数越多，计算耗时越长">
              <div class="segmented">
                {[6, 10, 20].map((n) => (
                  <button
                    key={n}
                    class={(simPrefs?.seeds ?? 10) === n ? 'active' : ''}
                    onClick={() => onSimPrefsPatch({ seeds: n })}
                  >
                    {n} 遍
                  </button>
                ))}
              </div>
            </Row>
          </section>
          <section class="card settings-card">
            <div class="settings-card-head">
              <h2>录像</h2>
              <button class="btn-ghost" onClick={onOpenVideoDir}>
                录像目录 ↗
              </button>
            </div>
            <Row title="同步录制游戏画面" hint="关闭后仍保存对局记录，可用棋盘回放">
              <Toggle
                label="同步录制游戏画面"
                checked={videoPrefs?.enabled ?? false}
                change={(enabled) => onVideoPrefsPatch({ enabled })}
              />
            </Row>
            {videoPrefs?.enabled && (
              <>
                <div class="st-row video-option">
                  <select
                    class="st-select"
                    value={videoPrefs.preset}
                    onChange={(e) =>
                      onVideoPrefsPatch({ preset: (e.target as HTMLSelectElement).value as VideoPresetId })
                    }
                  >
                    <option value="standard">标准（推荐）· 1280×720 · 20fps · 动态码率 ≤2.5M</option>
                    <option value="high">高画质 · 1920×1080 · 30fps · 动态码率 ≤5M</option>
                    <option value="dev">轻量 · 960×540 · 5fps · 动态码率 ≤1M</option>
                    <option value="custom">自定义参数…</option>
                  </select>
                </div>

                <div class="st-row video-option">
                  <select
                    class="st-select"
                    value={videoPrefs.captureMethod ?? 'auto'}
                    onChange={(e) =>
                      onVideoPrefsPatch({
                        captureMethod: (e.target as HTMLSelectElement).value as 'auto' | 'ScreenDC',
                      })
                    }
                    title="WGC 窗口直采防遮挡；如遇 N 卡高刷屏切窗鼠标卡顿可切为屏幕区域截取"
                  >
                    <option value="auto">采集：窗口直采 WGC（防遮挡，推荐）</option>
                    <option value="ScreenDC">采集：屏幕区域截取（不卡鼠标，会被前置窗遮挡）</option>
                  </select>
                </div>

                {videoPrefs.preset === 'custom' && (
                  <div class="st-cfg-grid video-option">
                    <label class="st-cfg-field">
                      宽度(0=原始)
                      <input
                        class="st-input"
                        type="number"
                        min={0}
                        max={3840}
                        step={16}
                        value={videoPrefs.width}
                        onChange={(e) =>
                          onVideoPrefsPatch({
                            preset: 'custom',
                            width: Number((e.target as HTMLInputElement).value),
                          })
                        }
                      />
                    </label>
                    <label class="st-cfg-field">
                      高度(0=原始)
                      <input
                        class="st-input"
                        type="number"
                        min={0}
                        max={2160}
                        step={16}
                        value={videoPrefs.height}
                        onChange={(e) =>
                          onVideoPrefsPatch({
                            preset: 'custom',
                            height: Number((e.target as HTMLInputElement).value),
                          })
                        }
                      />
                    </label>
                    <label class="st-cfg-field">
                      帧率 / 码率(kbps)
                      <div style={{ display: 'flex', gap: '4px' }}>
                        <input
                          class="st-input"
                          type="number"
                          min={1}
                          max={60}
                          value={videoPrefs.fps}
                          onChange={(e) =>
                            onVideoPrefsPatch({
                              preset: 'custom',
                              fps: Number((e.target as HTMLInputElement).value),
                            })
                          }
                        />
                        <input
                          class="st-input"
                          type="number"
                          min={500}
                          max={25000}
                          step={500}
                          value={videoPrefs.bitrateKbps}
                          onChange={(e) =>
                            onVideoPrefsPatch({
                              preset: 'custom',
                              bitrateKbps: Number((e.target as HTMLInputElement).value),
                            })
                          }
                        />
                      </div>
                    </label>
                  </div>
                )}

                {!hasFfmpeg && (
                  <div class="st-live-msg" style={{ color: '#fde68a' }}>
                    未检测到 ffmpeg，将自动回退为 AVI (MJPEG) 格式保存。
                  </div>
                )}
              </>
            )}
          </section>
        </>
      )}
    </div>
  );
}

/** 游戏外的复盘部分：主窗口、战绩来源与本地数据。children 放在两张卡片之间。 */
export function ReviewSettings({ children, ...props }: CompanionProps & { children?: ComponentChildren }) {
  const { prefs, update, appInfo, devFeatures, devMode, onToggleDevMode, onOpenAppDir, onOpenDataDir, onOpenLogsDir } = props;
  return (
    <div class="companion">
      <section class="card settings-card">
        <div class="settings-card-head">
          <h2>复盘界面</h2>
        </div>
        <Row title="一局结束后" hint="窗口在托盘里也会弹出；正在回放、编辑攻略或已开新局时不打断">
          <select
            class="st-select"
            value={prefs.afterMatch}
            onChange={(e) => update({ afterMatch: e.currentTarget.value as StudioPrefs['afterMatch'] })}
          >
            <option value="notice">在主界面提示</option>
            <option value="open">自动弹出窗口并跳到这一局</option>
            <option value="quiet">仅刷新列表</option>
          </select>
        </Row>
        <Row title="启动页面">
          <div class="segmented">
            {(['总览', '对局', '攻略中心', '设置'] as const)
              .filter((p) => p !== '攻略中心' || devFeatures)
              .map((start) => (
                <button class={prefs.start === start ? 'active' : ''} onClick={() => update({ start })}>
                  {start}
                </button>
              ))}
          </div>
        </Row>
        <Row title="复盘内容缩放">
          <div class="segmented">
            {[90, 100, 110, 125].map((scale) => (
              <button class={scale === prefs.scale ? 'active' : ''} onClick={() => update({ scale })}>
                {scale}%
              </button>
            ))}
          </div>
        </Row>
        <Row title="界面动效">
          <Toggle label="界面动效" checked={prefs.motion} change={(motion) => update({ motion })} />
        </Row>
        <Row title="关闭窗口" hint="自动模式下，伴侣运行时收进托盘，其余时间退出">
          <select
            class="st-select"
            value={prefs.close}
            onChange={(e) => update({ close: e.currentTarget.value as StudioPrefs['close'] })}
          >
            <option value="auto">自动</option>
            <option value="tray">收进托盘</option>
            <option value="ask">每次询问</option>
            <option value="exit">退出程序</option>
          </select>
        </Row>
      </section>
      {children}
      <section class="card settings-card">
        <div class="settings-card-head">
          <h2>数据与版本</h2>
          <span class="setting-desc" title={appInfo?.spSource}>
            Arknights Live v{appInfo?.version ?? '—'}
            {devFeatures && ' · 开发版'}
            {appInfo?.spCommit && ' · 模拟器 ' + appInfo.spCommit.slice(0, 7)}
          </span>
        </div>
        <Row title="生涯统计" hint="重新扫描本地记录并重算摘要，保留原始文件">
          <button class="btn-ghost" data-rebuild onClick={props.rebuild}>
            重建统计
          </button>
        </Row>
        <Row title="本地文件" hint="查看对局记录、程序文件与运行日志">
          <button class="btn-ghost" onClick={onOpenDataDir}>
            数据目录 ↗
          </button>
          <button class="btn-ghost" onClick={onOpenAppDir}>
            程序目录 ↗
          </button>
          <button class="btn-ghost" onClick={onOpenLogsDir}>
            日志目录 ↗
          </button>
        </Row>
        {devFeatures && (
          <Row title="开发者模式" hint="在回放中显示原始收包信息">
            <Toggle label="开发者模式" checked={devMode} change={onToggleDevMode} />
          </Row>
        )}
      </section>
    </div>
  );
}
