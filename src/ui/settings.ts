/** Persistent player settings (localStorage). */
export interface Settings {
  muted: boolean;
  reducedFx: boolean;
  planTime: number; // seconds; 0 = no timer
  battleSpeed: 1 | 2;
  seenHowTo: boolean;
  name: string;
}

const KEY = 'aetherfall.settings.v1';
const DEF: Settings = { muted: false, reducedFx: false, planTime: 30, battleSpeed: 1, seenHowTo: false, name: 'You' };

export const settings: Settings = (() => {
  try {
    return { ...DEF, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
  } catch {
    return { ...DEF };
  }
})();

export function saveSettings() {
  try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* private mode */ }
}
