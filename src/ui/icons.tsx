const PATHS = {
  collection: 'M3 4h5v16H3zM8 4h5v16H8zM14 6l4-1 4 14-4 1zM3 15h10',
  star: 'M12 2l2.7 7.300L22 12l-7.300 2.700L12 22l-2.700-7.300L2 12l7.300-2.700Z',
  pin: 'M12 21s-6.500-5.600-6.500-11a6.500 6.500 0 0 1 13 0c0 5.400-6.500 11-6.500 11ZM12 7.800a2.200 2.200 0 1 0 0 4.400 2.200 2.200 0 0 0 0-4.400Z',
  up: 'M12 19V5M6 11l6-6 6 6',
  down: 'M12 5v14M6 13l6 6 6-6',
  arrange: 'M4 6h10M4 12h10M4 18h10M19 4v16M19 4l-2.500 2.500M19 4l2.500 2.500M19 20l-2.500-2.500M19 20l2.500-2.500',
  decks: 'M8.5 4.5 18 7l-3.6 13.5L4.9 18 8.5 4.5ZM11 3.2l8.6 1.4-.6 3.6',
  scan: 'M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16M8.5 8h7v8h-7z',
  search: 'M11 4.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13ZM16 16l4.5 4.5',
  stats: 'M5 20V11M12 20V4M19 20v-6',
  gear: 'M12 9.2a2.8 2.8 0 1 0 0 5.600 2.800 2.800 0 0 0 0-5.600ZM10.300 3.500h3.400l.5 2.500 1.700.950 2.400-.850 1.700 2.950-1.900 1.650v1.950l1.900 1.650-1.700 2.950-2.400-.850-1.700.950-.5 2.500h-3.400l-.5-2.500-1.700-.950-2.400.850L4 14.300l1.900-1.650V10.700L4 9.050 5.700 6.100l2.400.850L9.800 6l.5-2.500Z',
  back: 'M15 5l-7 7 7 7',
  close: 'M6 6l12 12M18 6L6 18',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  more: 'M5.5 12h.01M12 12h.01M18.5 12h.01',
  filter: 'M4 6h16M7 12h10M10 18h4',
  sort: 'M8 5v14M8 19l-3-3M8 19l3-3M16 19V5M16 5l-3 3M16 5l3 3',
  grid: 'M5 4.5h5v7H5zM14 4.5h5v7h-5zM5 14.5h5v5H5zM14 14.5h5v5h-5z',
  list: 'M4 6h16M4 12h16M4 18h16',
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
  account: 'M12 4.500a3.800 3.800 0 1 0 0 7.600 3.800 3.800 0 0 0 0-7.600ZM4.500 20c.800-4 3.700-5.500 7.500-5.500s6.700 1.500 7.500 5.500',
} as const;
export type IconName = keyof typeof PATHS;
export function Icon({ name, size = 24 }: { name: IconName; size?: number }) {
  return (
    <svg className="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={name === 'more' ? 3 : 1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}
