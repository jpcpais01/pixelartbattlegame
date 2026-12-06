/** Persistent player settings (localStorage). */
export interface Settings {
  muted: boolean;
  music: boolean;
  /** volume trims 0..1 */
  fxVol: number;
  musicVol: number;
  /** softer flashes + no chromatic split */
  reducedFx: boolean;
  /** screen shake on/off (drives stage.shakeScale) */
  shake: boolean;
  /** navigator.vibrate on key actions */
  haptics: boolean;
  planTime: number; // seconds; 0 = no timer
  battleSpeed: 1 | 2 | 3;
  seenHowTo: boolean;
  /** one-time coach hints already shown */
  tips: string[];
  name: string;
}

const KEY = 'aetherfall.settings.v1';
const DEF: Settings = { muted: false, music: true, fxVol: 1, musicVol: 1, reducedFx: false, shake: true, haptics: true, planTime: 30, battleSpeed: 1, seenHowTo: false, tips: [], name: 'You' };

export const settings: Settings = (() => {
  try {
    const s = { ...DEF, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') } as Settings;
    if (![1, 2, 3].includes(s.battleSpeed)) s.battleSpeed = 1;
    if (!Array.isArray(s.tips)) s.tips = [];
    if (typeof s.fxVol !== 'number') s.fxVol = 1;
    if (typeof s.musicVol !== 'number') s.musicVol = 1;
    return s;
  } catch {
    return { ...DEF, tips: [] };
  }
})();

export function saveSettings() {
  try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* private mode */ }
}

/** short haptic pulse for key actions (no-op where unsupported or disabled) */
export function buzz(p: number | number[] = 8) {
  if (!settings.haptics) return;
  try { navigator.vibrate?.(p); } catch { /* ignore */ }
}

export function tipSeen(id: string) {
  return settings.tips.includes(id);
}
export function markTip(id: string) {
  if (settings.tips.includes(id)) return;
  settings.tips.push(id);
  saveSettings();
}
