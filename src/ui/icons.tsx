const PATHS = {
  play: 'M8 5l11 7-11 7z',
  pause: 'M8.500 5v14M15.500 5v14',
  step: 'M6 5l9 7-9 7zM18.500 5v14',
  stepBack: 'M18 5l-9 7 9 7zM5.500 5v14',
  skip: 'M4 6l7 6-7 6zM13 6l7 6-7 6z',
  skipBack: 'M20 6l-7 6 7 6zM11 6l-7 6 7 6z',
  sound: 'M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM15.500 9a4 4 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11',
  mute: 'M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM16 9.500l5 5M21 9.500l-5 5',
  eye: 'M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12ZM12 9.200a2.800 2.800 0 1 0 0 5.600 2.800 2.800 0 0 0 0-5.600Z',
  playtest: 'M3 3l4 1 11 12-2 2L4 7zM14 20l6-6m-3 3 4 4M14 9l4-5 3-1-1 4-4 4M9 14l-3 3m-2-3 6 6m-3-3-4 4',
  collection: 'M3 4h5v16H3zM8 4h5v16H8zM14 6l4-1 4 14-4 1zM3 15h10',
  value: 'M12 4c4.400 0 8 1.600 8 3.500S16.400 11 12 11 4 9.400 4 7.500 7.600 4 12 4ZM4 7.500v4.500c0 1.900 3.600 3.500 8 3.500s8-1.600 8-3.500V7.500M4 12v4.500C4 18.400 7.600 20 12 20s8-1.600 8-3.500V12',
  star: 'M12 2l2.7 7.300L22 12l-7.300 2.700L12 22l-2.700-7.300L2 12l7.300-2.700Z',
  tag: 'M4 4.500h7.500l8.500 8.500-7 7L4.500 11.500zM8.200 8.700h.01',
  pin: 'M12 21s-6.500-5.600-6.500-11a6.500 6.500 0 0 1 13 0c0 5.400-6.500 11-6.500 11ZM12 7.800a2.200 2.200 0 1 0 0 4.400 2.200 2.200 0 0 0 0-4.400Z',
  up: 'M12 19V5M6 11l6-6 6 6',
  down: 'M12 5v14M6 13l6 6 6-6',
  arrange: 'M4 6h10M4 12h10M4 18h10M19 4v16M19 4l-2.500 2.500M19 4l2.500 2.500M19 20l-2.500-2.500M19 20l2.500-2.500',
  decks: 'M8.5 4.5 18 7l-3.6 13.5L4.9 18 8.5 4.5ZM11 3.2l8.6 1.4-.6 3.6',
  scan: 'M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16M8.5 8h7v8h-7z',
  search: 'M11 4.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13ZM16 16l4.5 4.5',
  stats: 'M5 20V11M12 20V4M19 20v-6',
  history: 'M4 12a8 8 0 1 0 2.600-5.900L4 8.500M4 4v4.500h4.500M12 7.500V12l3 2',
  gear: 'M12 9.2a2.8 2.8 0 1 0 0 5.600 2.800 2.800 0 0 0 0-5.600ZM10.300 3.500h3.400l.5 2.500 1.700.950 2.400-.850 1.700 2.950-1.900 1.650v1.950l1.900 1.650-1.700 2.950-2.400-.850-1.700.950-.5 2.500h-3.400l-.5-2.500-1.700-.950-2.400.850L4 14.300l1.900-1.650V10.700L4 9.050 5.700 6.100l2.400.850L9.800 6l.5-2.500Z',
  help: 'M12 3.500a8.500 8.500 0 1 0 0 17 8.500 8.500 0 0 0 0-17ZM9.600 9.700a2.450 2.450 0 1 1 3.700 2.100c-.8.500-1.300 1-1.300 1.900M12 16.700h.01',
  rulings: 'M12 6.500C10 5 7 4.500 3.500 4.500v13.500c3.500 0 6.500.500 8.500 2 2-1.500 5-2 8.500-2V4.500C17 4.500 14 5 12 6.500ZM12 6.500V20',
  back: 'M15 5l-7 7 7 7',
  close: 'M6 6l12 12M18 6L6 18',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  more: 'M5.5 12h.01M12 12h.01M18.5 12h.01',
  filter: 'M4 6h16M7 12h10M10 18h4',
  sort: 'M8 5v14M8 19l-3-3M8 19l3-3M16 19V5M16 5l-3 3M16 5l3 3',
  grid: 'M5 4.5h5v7H5zM14 4.5h5v7h-5zM5 14.5h5v5H5zM14 14.5h5v5h-5z',
  columns: 'M4 4.500h4.500v15H4zM9.800 4.500h4.500v15H9.800zM15.600 4.500H20v15h-4.400z',
  list: 'M4 6h16M4 12h16M4 18h16',
  print: 'M7 8V3h10v5M7 17H4v-7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v7h-3M7 14h10v7H7z',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  flip: 'M4 12a8 8 0 0 1 13.7-5.6L20 8.5M20 4v4.5h-4.5M20 12a8 8 0 0 1-13.7 5.6L4 15.5M4 20v-4.5h4.5',
  share: 'M12 15V4M8 7.5 12 3.5l4 4M6 11H5v9h14v-9h-1',
  trash: 'M5 7h14M10 7V4.5h4V7M7 7l.8 13h8.4L17 7M10.3 10.5v6M13.7 10.5v6',
  light: 'M9 21h6M9.5 18h5c0-3 3-4.200 3-8A5.5 5.5 0 0 0 6.500 10c0 3.800 3 5 3 8Z',
  photo: 'M4 6h16v13H4zM4 16l5-5 4 4 2.500-2.500L20 17M15.500 9.500h.01',
  edit: 'M4 20l1-4L16 5l3 3L8 19l-4 1Z',
  warn: 'M12 4 2.800 20h18.400L12 4ZM12 10v4.500M12 17.300h.01',
  chevron: 'M9 5l7 7-7 7',
  download: 'M12 4v11M8 11.500l4 4 4-4M5 20h14',
  upload: 'M12 15.500v-11M8 8.500l4-4 4 4M5 20h14',
  friends: 'M9 5a3.400 3.400 0 1 0 0 6.800A3.400 3.400 0 0 0 9 5ZM2.500 19.500c.600-3.600 3.100-5 6.500-5s5.900 1.400 6.500 5M15.500 5.300a3.200 3.200 0 0 1 0 6.200M17.500 14.800c2.200.600 3.600 2.100 4 4.700',
  account: 'M12 4.500a3.800 3.800 0 1 0 0 7.600 3.800 3.800 0 0 0 0-7.600ZM4.500 20c.800-4 3.700-5.500 7.500-5.500s6.700 1.500 7.500 5.500',
} as const;
/** One for each purpose in Search, drawn for this app. */
const PURPOSE: Record<string, string> = {
  'card-draw': 'M4 7h12v15H4z M8 4h11v14 M12 1h10v13 M7 12h6m-3-3v6',
  'mana-ramp': 'M4 21h16M12 21V11M12 18Q3 19 3 10Q11 10 12 18M12 13Q11 3 21 3Q21 12 12 13',
  removal: 'M4 3l6 2 11 14-2 2L5 9zM20 3l-6 2-1 2m-4 5-6 7 2 2 6-7M3 13l7 7M21 13l-7 7',
  protection: 'M12 2Q7 6 3 6Q3 18 12 22Q21 18 21 6Q17 6 12 2ZM8 12l3 3 5-6',
  'board-wipes': 'M2 17q3-3 6 0t6 0t7 0M2 21q3-3 6 0t6 0t7 0M12 2v11M4 5l5 8M20 5l-5 8',
  tokens: 'M2 6l6-3 6 3v7l-6 3-6-3zM2 6l6 3 6-3M8 9v7M17 9l5 3v7l-6 3-5-3M16 15l6-3M16 15v7',
  tutors: 'M17 10a7 7 0 11-14 0 7 7 0 0114 0Zm-2 5 6 6M10 6v8M6 10h8',
  recursion: 'M4 11a8 8 0 0 1 15-3l1 2M20 5v5h-5M20 13a8 8 0 0 1-15 3l-1-2M4 19v-5h5',
  graveyard: 'M3 21h18M6 18V8a6 6 0 1 1 12 0v10M9 10h6m-3-3v8',
  interaction: 'M2 7h17l-4-4M22 17H5l4 4M8 3l-5 4 5 4M16 13l5 4-5 4',
};
export function PurposeIcon({ name }: { name: string }) {
  return <svg className="icon" width={24} height={24} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={PURPOSE[name]} /></svg>;
}
export type IconName = keyof typeof PATHS;
export function Icon({ name, size = 24 }: { name: IconName; size?: number }) {
  return (
    <svg className="icon" width={size} height={size} viewBox="0 0 24 24" fill={name === 'play' ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={name === 'more' ? 3 : 1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}
