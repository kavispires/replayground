import type { CriminalArchetype, CustomerArchetype } from './types';

export interface ArchetypeDefinition {
  id: CustomerArchetype;
  name: string;
  weight: number;
  orderMultiplier: number;
  patienceFactor: number;
  isCriminal: boolean;
  description: string;
}

export const ARCHETYPES: Readonly<Record<CustomerArchetype, ArchetypeDefinition>> = {
  regular_a: {
    id: 'regular_a',
    name: 'Regular',
    weight: 35,
    orderMultiplier: 1,
    patienceFactor: 1,
    isCriminal: false,
    description: 'A hungry neighbor. Standard order.',
  },
  regular_b: {
    id: 'regular_b',
    name: 'Big Eater',
    weight: 25,
    orderMultiplier: 2,
    patienceFactor: 1,
    isCriminal: false,
    description: 'Orders double, pays double.',
  },
  banker: {
    id: 'banker',
    name: 'Banker',
    weight: 10,
    orderMultiplier: 1,
    patienceFactor: 1,
    isCriminal: false,
    description: 'Deliver to auto-collect every tip on the map for 10 s.',
  },
  movie_star: {
    id: 'movie_star',
    name: 'Movie Star',
    weight: 8,
    orderMultiplier: 4,
    patienceFactor: 0.65,
    isCriminal: false,
    description: 'Impatient, pays ×4 and drops a $500 tip.',
  },
  gossip: {
    id: 'gossip',
    name: 'Gossip',
    weight: 8,
    orderMultiplier: 2,
    patienceFactor: 1,
    isCriminal: false,
    description: 'Deliver and everyone waiting switches to her topping.',
  },
  monk: {
    id: 'monk',
    name: 'Monk',
    weight: 8,
    orderMultiplier: 1,
    patienceFactor: 1,
    isCriminal: false,
    description:
      'Deliver to slow time to half speed for 8 s. In Memory and Simon Says, the next wave shows 50% longer.',
  },
  clown: {
    id: 'clown',
    name: 'Clown',
    weight: 6,
    orderMultiplier: 2,
    patienceFactor: 1,
    isCriminal: false,
    description: 'Deliver and everyone waiting scrambles to other toppings.',
  },
  policeman: {
    id: 'policeman',
    name: 'Policeman',
    weight: 0,
    orderMultiplier: 4,
    patienceFactor: 1.1,
    isCriminal: false,
    description: 'Orders from the police station after his car brings in a crook. Pays ×4.',
  },
  crank_caller: {
    id: 'crank_caller',
    name: 'Crank Caller',
    weight: 0,
    orderMultiplier: 0,
    patienceFactor: 1,
    isCriminal: true,
    description: 'Report to the police for $500. Sending a pizza ruins your combo.',
  },
  thief: {
    id: 'thief',
    name: 'Thief',
    weight: 0,
    orderMultiplier: 0,
    patienceFactor: 1,
    isCriminal: true,
    description: 'Report for $500. Sending a pizza loses $150 and half a star.',
  },
  graffiti_artist: {
    id: 'graffiti_artist',
    name: 'Graffiti Artist',
    weight: 0,
    orderMultiplier: 0,
    patienceFactor: 1,
    isCriminal: true,
    description: 'Report for $500. Sending a pizza paints over that kitchen for 5 s.',
  },
};

/** Archetypes introduced by each city, in campaign order (cities 10–12 add nothing new). */
export const ARCHETYPE_UNLOCKS: readonly (readonly CustomerArchetype[])[] = [
  ['regular_a', 'regular_b'],
  ['crank_caller', 'policeman'],
  ['banker'],
  ['movie_star'],
  ['thief'],
  ['gossip'],
  ['monk'],
  ['clown'],
  ['graffiti_artist'],
  [],
  [],
  [],
];

export function getAllowedArchetypesForCity(cityIndex: number): CustomerArchetype[] {
  return ARCHETYPE_UNLOCKS.slice(0, cityIndex + 1).flat();
}

export const CRIMINALS: readonly CriminalArchetype[] = ['crank_caller', 'thief', 'graffiti_artist'];

export function isCriminalArchetype(archetype: CustomerArchetype): archetype is CriminalArchetype {
  return ARCHETYPES[archetype].isCriminal;
}
