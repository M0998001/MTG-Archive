import { useState } from 'react';
import type { Goal } from '../store/types.ts';
import { useEnv } from '../ui/app-context.ts';
import { Browse } from '../ui/browse.tsx';
import { Header } from '../ui/parts.tsx';
import { go } from '../ui/router.ts';
import { GoalSheet } from './Goals.tsx';

export function Search() {
  const env = useEnv();
  const [goal, setGoal] = useState<Partial<Goal>>();
  return (
    <>
      <Header title="Search" />
      <main><Browse id="search" env={env} placeholder="Card name or search terms" onOpen={(r) => go(`card/${r.card.oid}?p=${r.print.id}`)}
        onGoal={(rows, perPrint) => setGoal({ count: perPrint ? 'prints' : 'cards', list: rows.map((r) => ({ oid: r.card.oid, print: r.print.id, name: r.card.name })) })} /></main>
      {goal && <GoalSheet start={goal} onClose={(id) => { setGoal(undefined); if (id) go(`goal/${id}`); }} />}
    </>
  );
}
