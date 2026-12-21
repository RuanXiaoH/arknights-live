export interface StudioPrefs {
  start: '总览' | '对局' | '设置' | '攻略中心';
  close: 'auto' | 'tray' | 'exit' | 'ask';
  autoStart: boolean;
  hideOnStart: boolean;
  afterMatch: 'notice' | 'open' | 'quiet';
  motion: boolean;
  scale: number;
}
export const studioDefaults: StudioPrefs = {
  start: '总览',
  close: 'auto',
  autoStart: false,
  hideOnStart: true,
  afterMatch: 'notice',
  motion: true,
  scale: 100,
};
export function normalizeStudioPrefs(raw: Partial<StudioPrefs>): StudioPrefs {
  const v = { ...studioDefaults, ...raw };
  return {
    start: ['总览', '对局', '设置', '攻略中心'].includes(v.start) ? v.start : '总览',
    close: ['auto', 'tray', 'exit', 'ask'].includes(v.close) ? v.close : 'auto',
    afterMatch: ['notice', 'open', 'quiet'].includes(v.afterMatch) ? v.afterMatch : 'notice',
    hideOnStart: v.hideOnStart !== false,
    autoStart: v.autoStart === true,
    motion: v.motion !== false,
    scale: [90, 100, 110, 125].includes(v.scale) ? v.scale : 100,
  };
}
