export interface GameEntry {
  id: string;
  title: string;
  inspiredBy: string;
  tagline: string;
  tags: string[];
  accent: string;
}

/** Every folder in `games/` should have an entry here so it shows up on the hub. */
export const games: GameEntry[] = [
  {
    id: 'cast-toons',
    title: 'Cast Toons',
    inspiredBy: 'Flip Toons',
    tagline: 'Hire animal stars, build your studio grid and chase fame across five seasons.',
    tags: ['Card game', 'Engine building', 'Bot simulator'],
    accent: '#efb45b',
  },
  {
    id: 'agent-boulevard',
    title: 'Agent Boulevard',
    inspiredBy: 'Agent Avenue',
    tagline: 'Bluff your way down the boulevard, recruit agents and catch the rival spy.',
    tags: ['Card game', 'Bluffing', 'Bot laboratory'],
    accent: '#91bd9c',
  },
  {
    id: 'got-five',
    title: 'Got Five!',
    inspiredBy: 'Got Five',
    tagline: 'Deduce the hidden tiles in your rack before the bots crack theirs.',
    tags: ['Tile game', 'Deduction'],
    accent: '#e5484d',
  },
  {
    id: 'race',
    title: 'Crazy Race',
    inspiredBy: 'Magical Athlete',
    tagline: 'Draft wacky racers with wild powers and bet on who crosses the line first.',
    tags: ['Racing', 'Drafting', 'Narrated'],
    accent: '#7c8cff',
  },
  {
    id: 'logic-vault',
    title: 'Logic Vault',
    inspiredBy: 'Turing Machine',
    tagline: 'Question hidden verifiers with punch-code proposals and crack the three-digit code.',
    tags: ['Deduction', 'Daily challenge', 'Beat the Machine'],
    accent: '#4caf50',
  },
  {
    id: 'pop-rush',
    title: 'Pop Rush',
    inspiredBy: 'Super Pang',
    tagline: 'Harpoon bouncing balloons into ever-smaller pieces across ten stages or an endless panic.',
    tags: ['Arcade', 'Action', 'Endless mode'],
    accent: '#ff4d8d',
  },
  {
    id: 'hotline-pizza',
    title: 'Hotline Pizza',
    inspiredBy: 'Pizza Frenzy',
    tagline:
      'Answer the phones, stack matching orders and race them to the right kitchen across twelve towns.',
    tags: ['Arcade', 'Time management', 'Three modes'],
    accent: '#e8553d',
  },
];

export function gameUrl(id: string, base: string = import.meta.env.BASE_URL): string {
  return `${base}games/${id}/`;
}
