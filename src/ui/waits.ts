// What's waiting for an answer, for the numbers on the tabs.
import { useAsked } from '../store/groups.ts';
import { usePeople } from '../store/people.ts';
import { useOffered } from '../store/trades.ts';

export function useWaits(): Record<string, number> {
  const asks = usePeople().people?.incoming.length ?? 0, offers = useOffered();
  return { account: asks + offers, play: useAsked() };
}
