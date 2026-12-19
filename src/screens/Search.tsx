import { useEnv } from '../ui/app-context.ts';
import { Browse } from '../ui/browse.tsx';
import { Header } from '../ui/parts.tsx';
import { go } from '../ui/router.ts';

export function Search() {
  const env = useEnv();
  return (
    <>
      <Header title="Search" />
      <main><Browse id="search" env={env} placeholder="Card name or search terms" onOpen={(r) => go(`card/${r.card.oid}?p=${r.print.id}`)} /></main>
    </>
  );
}
