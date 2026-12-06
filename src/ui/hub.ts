/** Opens the meta hub (Summon / Store / Collection) over the current screen. */
import { Hub, type HubTab } from './meta';
import { summonTab } from './gacha';
import { storeTab } from './store';
import { collectionTab } from './collection';

let open: Hub | null = null;
export function openHub(parent: HTMLElement, tab: HubTab = 'summon', onClose?: () => void) {
  if (open?.el.isConnected) { open.go(tab); return open; }
  open = new Hub(parent, { summon: summonTab, store: storeTab, collection: collectionTab }, tab, () => { open = null; onClose?.(); });
  return open;
}
