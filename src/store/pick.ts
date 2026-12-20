// The pick list in use. It stays on this device, survives the app closing, and never changes a card.
import type { PickList } from '../core/picks.ts';
import { beside } from './beside.ts';
import { PICK } from './history.ts';

const list = beside<PickList>(PICK, (l) => l.v === 1);
export const getPick = list.get;
export const usePick = list.use;
/** Keep this list, or none. */
export const setPick = list.set;
