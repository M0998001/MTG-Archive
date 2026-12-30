// The pick list in use. It follows the account if there is one, survives the app closing, and never changes a card.
import type { PickList } from '../core/picks.ts';
import { beside } from './beside.ts';
import { PICK } from './history.ts';

const list = beside<PickList>(PICK, (l) => l.v === 1);
export const getPick = list.get;
export const usePick = list.use;
export const pickReady = list.ready;
export const watchPick = list.watch;
/** Keep this list, or none. */
export const setPick = list.set;
