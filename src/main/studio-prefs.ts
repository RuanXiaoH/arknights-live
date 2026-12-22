export interface StudioPrefs {
  start: '总览' | '对局' | '设置' | '攻略中心';
  close: 'auto' | 'tray' | 'exit' | 'ask';
  autoStart: boolean;
  hideOnStart: boolean;
  afterMatch: 'notice' | 'open' | 'quiet';
  /** 对局结束后自动同步森空岛战绩（会联网，默认关闭） */
  sklandAutoSync: boolean;
  motion: boolean;
  scale: number;
}
export const studioDefaults: StudioPrefs = {
  start: '总览',
  close: 'auto',
  autoStart: false,
  hideOnStart: true,
  afterMatch: 'open',
  sklandAutoSync: false,
  motion: true,
  scale: 100,
};
export function normalizeStudioPrefs(raw: Partial<StudioPrefs>): StudioPrefs {
  const v = { ...studioDefaults, ...raw };
  return {
    start: ['总览', '对局', '设置', '攻略中心'].includes(v.start) ? v.start : '总览',
    close: ['auto', 'tray', 'exit', 'ask'].includes(v.close) ? v.close : 'auto',
    afterMatch: ['notice', 'open', 'quiet'].includes(v.afterMatch) ? v.afterMatch : 'open',
    sklandAutoSync: v.sklandAutoSync === true,
    hideOnStart: v.hideOnStart !== false,
    autoStart: v.autoStart === true,
    motion: v.motion !== false,
    scale: [90, 100, 110, 125].includes(v.scale) ? v.scale : 100,
  };
}
