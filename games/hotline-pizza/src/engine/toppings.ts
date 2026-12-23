import { LEVEL_CURVE } from './constants';
import type { ToppingDefinition, ToppingLevel, ToppingTier } from './types';

function tiers(names: readonly [string, string, string, string]): ToppingDefinition['tiers'] {
  const make = (index: number): ToppingTier => ({
    level: (index + 1) as ToppingLevel,
    name: names[index],
    baseValue: LEVEL_CURVE[index].baseValue,
    maxStack: LEVEL_CURVE[index].maxStack,
  });
  return [make(0), make(1), make(2), make(3)];
}

/** All 26 toppings: 4 starters followed by the unlockables in campaign order. */
export const TOPPINGS: readonly ToppingDefinition[] = [
  {
    id: 'cheese',
    color: '#F6C445',
    funFact: 'Stretchy enough to need its own zip code.',
    tiers: tiers(['Mozzarella', 'Four-Cheese', 'Aged Reserve', 'Golden Melt']),
  },
  {
    id: 'pepperoni',
    color: '#C93B2B',
    funFact: 'Curls into tiny grease cups when it bakes just right.',
    tiers: tiers(['Pepperoni', 'Crispy Cup', 'Smoked Spice', 'Volcano Slice']),
  },
  {
    id: 'mushroom',
    color: '#A98467',
    funFact: 'A fungi to have at any party.',
    tiers: tiers(['Button Shroom', 'Portobello', 'Wild Porcini', 'Forest Truffle']),
  },
  {
    id: 'sausage',
    color: '#8D4B32',
    funFact: 'The fennel seeds are doing a lot of quiet work.',
    tiers: tiers(['Classic Sausage', 'Fennel Link', 'Tuscan Roast', 'Grillmaster']),
  },
  {
    id: 'onion',
    color: '#C08497',
    funFact: 'Has layers, like every good dispatcher.',
    tiers: tiers(['Sweet Onion', 'Red Ring', 'Caramelized', 'No-Cry Pearl']),
  },
  {
    id: 'olive',
    color: '#3D405B',
    funFact: "Fits perfectly on a fingertip. Please don't.",
    tiers: tiers(['Black Olive', 'Green Stuffed', 'Kalamata', 'Imperial Grove']),
  },
  {
    id: 'tomato',
    color: '#E63946',
    funFact: 'Technically a fruit, legally a topping.',
    tiers: tiers(['Roma Tomato', 'Cherry Pop', 'Sun-Dried', 'Heirloom Ruby']),
  },
  {
    id: 'bell_pepper',
    color: '#4CAF50',
    funFact: 'Turns sweeter as it changes color.',
    tiers: tiers(['Green Pepper', 'Sweet Trio', 'Fire-Roasted', 'Rainbow Crunch']),
  },
  {
    id: 'bacon',
    color: '#B54434',
    funFact: 'Makes every phone in town ring a little louder.',
    tiers: tiers(['Crisp Bacon', 'Maple Glazed', 'Thick-Cut', 'Sizzle Crown']),
  },
  {
    id: 'ham',
    color: '#F28482',
    funFact: 'Sliced thin enough to read a menu through.',
    tiers: tiers(['Deli Ham', 'Honey Baked', 'Parma Ribbon', 'Royal Prosciutto']),
  },
  {
    id: 'meatball',
    color: '#6F3B2C',
    funFact: 'Rolls off the pie if you brake too hard.',
    tiers: tiers(['Mini Meatball', 'Herb-Rolled', 'Braised Classic', "Nonna's Legend"]),
  },
  {
    id: 'corn',
    color: '#FFD166',
    funFact: "A popular pick in more countries than you'd guess.",
    tiers: tiers(['Sweet Corn', 'Buttered Kernel', 'Charred Street', 'Golden Harvest']),
  },
  {
    id: 'pineapple',
    color: '#F4D35E',
    funFact: 'Starts arguments at family dinners since forever.',
    tiers: tiers(['Tidbit', 'Grilled Ring', 'Island Glaze', 'Aloha Debate']),
  },
  {
    id: 'anchovy',
    color: '#5C7AEA',
    funFact: 'Small fish, very big opinions.',
    tiers: tiers(['Anchovy', 'Salted Fillet', 'Garlic Cured', 'Silver Decoy']),
  },
  {
    id: 'shrimp',
    color: '#FF7F6B',
    funFact: "Curls into a C when it's cooked. C for Customer.",
    tiers: tiers(['Bay Shrimp', 'Garlic Butter', 'Cajun Sear', "Captain's Catch"]),
  },
  {
    id: 'lobster',
    color: '#D62828',
    funFact: 'The fanciest thing ever delivered on a scooter.',
    tiers: tiers(['Lobster Bite', 'Drawn Butter', 'Coastal Tail', 'Five-Star Claw']),
  },
  {
    id: 'ice_cube',
    color: '#7BDFF2',
    funFact: 'Only ordered in towns where it never melts.',
    tiers: tiers(['Ice Cube', 'Vanilla Chill', 'Crushed Frost', 'Absolute Zero']),
  },
  {
    id: 'smoked_salmon',
    color: '#FA8072',
    funFact: 'Brunch, but make it a pizza.',
    tiers: tiers(['Lox Slice', 'Dill Cured', 'Cedar Plank', 'Fjord Platinum']),
  },
  {
    id: 'marshmallow',
    color: '#FFF1E6',
    funFact: 'Toast it golden, never on fire.',
    tiers: tiers(['Mini Puff', 'Toasted Camp', "S'more Swirl", 'Cloud Nine']),
  },
  {
    id: 'chocolate',
    color: '#5C3317',
    funFact: 'Dessert pizza is a pizza. We checked.',
    tiers: tiers(['Milk Choco', 'Dark Ganache', 'Hazelnut Drizzle', 'Velvet Fondue']),
  },
  {
    id: 'chicken_wing',
    color: '#D97724',
    funFact: 'Comes with a napkin the size of a flag.',
    tiers: tiers(['Crispy Wing', 'Honey BBQ', 'Tangy Buffalo', 'Five Golden Wings']),
  },
  {
    id: 'french_fries',
    color: '#E9B44C',
    funFact: 'Carbs on carbs, a bold dispatch decision.',
    tiers: tiers(['Classic Fries', 'Crinkle Cut', 'Garlic Parmesan', 'Midnight Basket']),
  },
  {
    id: 'jalapeno',
    color: '#2D936C',
    funFact: 'Keep a glass of milk near the kitchen.',
    tiers: tiers(['Green Slice', 'Pickled Zing', 'Blistered Heat', 'Dragon Breath']),
  },
  {
    id: 'black_bean',
    color: '#3B2F2F',
    funFact: 'Grows on you. Possibly literally.',
    tiers: tiers(['Black Bean', 'Spiced Mash', 'Fiesta Simmer', 'Beanstalk Beans']),
  },
  {
    id: 'rock_candy',
    color: '#B388EB',
    funFact: 'Crunchy in zero gravity, crunchier on the Moon.',
    tiers: tiers(['Sugar Crystal', 'Berry Quartz', 'Comet Pop', 'Nebula Geode']),
  },
  {
    id: 'gold_leaf',
    color: '#EAB308',
    funFact: 'Worth more than the delivery scooter.',
    tiers: tiers(['Gold Flake', '24-Karat', 'Stardust Foil', 'Galactic Mint']),
  },
];

export const TOPPINGS_BY_ID: Readonly<Record<string, ToppingDefinition>> = Object.fromEntries(
  TOPPINGS.map((topping) => [topping.id, topping]),
);

export const CUSTOM_PREFIX = 'custom:';

export function isCustomToppingId(id: string): boolean {
  return id.startsWith(CUSTOM_PREFIX);
}

export function clampLevel(level: number | undefined): ToppingLevel {
  return Math.max(1, Math.min(4, Math.round(level ?? 1))) as ToppingLevel;
}

export function levelStats(level: number | undefined): { baseValue: number; maxStack: number } {
  return LEVEL_CURVE[clampLevel(level) - 1];
}

/** Display name of a regular topping at a level; custom pizzas are named by the player. */
export function toppingName(
  id: string,
  level: number | undefined,
  customNames: Record<string, string> = {},
): string {
  const topping = TOPPINGS_BY_ID[id];
  if (topping) return topping.tiers[clampLevel(level) - 1].name;
  return customNames[id] ?? 'Custom pizza';
}
