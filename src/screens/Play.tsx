// Everything to do with playing: a life counter for the table, the people you play with, and games that play themselves.
import { useEffect } from 'react';
import { outWhy, seatName } from '../core/pod.ts';
import { useCloud } from '../store/cloud.ts';
import { loadPeople, usePeople } from '../store/people.ts';
import { tableAt, useGroups, useTable } from '../store/groups.ts';
import { useData } from '../store/store.ts';
import { Button, Header, IconButton, MenuItem } from '../ui/parts.tsx';
import { go } from '../ui/router.ts';
import { UsernameForm } from '../ui/username.tsx';
import { useWide } from '../ui/wide.ts';
import { GroupList } from './Groups.tsx';

export function PlayPage() {
  const cloud = useCloud(), table = useTable(), { decks } = useData(), { people } = usePeople(), { groups } = useGroups(), wide = useWide() > 0;
  useEffect(() => { if (cloud.session && !people) void loadPeople(); }, [cloud.session?.userId]);
  const mine = decks.filter((d) => d.format === 'commander' && d.cards.length > 0).slice(0, 6);
  return (
    <>
      <Header top title="Play" actions={!wide && <IconButton icon="gear" label="Settings" onClick={() => go('settings')} />} />
      <main className="play">
        <section><h2>At the table</h2>
          {table ? <><p>{table.places.map((p) => `${seatName(p)} ${outWhy(p) ? 'is out' : `at ${p.life}`}`).join(', ')}.</p><Button kind="main" icon="play" wide onClick={() => go(tableAt(table))}>Back to the game{table.group && groups?.find((g) => g.id === table.group) ? ` in ${groups.find((g) => g.id === table.group)!.name}` : ''}</Button></>
            : <><p className="hint">Life, commander damage and poison for up to eight players. No account needed.</p><Button kind="main" icon="heart" wide onClick={() => go('table/quick')}>Start a life counter</Button></>}
        </section>
        {!cloud.configured ? null : !cloud.session ? <section><h2>Playgroups</h2><p className="hint">Put the people you play with in a group. Everyone can report games, and it keeps the standings, win rates and stats for each deck.</p><Button onClick={() => go('account')}>Sign in to use playgroups</Button></section>
          : people && !people.username ? <section><h2>Playgroups</h2><UsernameForm /></section> : <GroupList />}
        <section><h2>Playtest</h2>
          <p className="hint">Commander games that play themselves, card by card. Watch how a deck does against another of yours, or one made up for it.</p>
          <Button icon="playtest" wide onClick={() => go('playtest')}>Set up a playtest</Button>
          {mine.map((d) => <MenuItem key={d.id} icon="play" onClick={() => go(`playtest?deck=${d.id}`)}>{d.name}</MenuItem>)}
        </section>
      </main>
    </>
  );
}
