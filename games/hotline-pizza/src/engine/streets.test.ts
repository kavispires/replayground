import { describe, expect, it } from 'vitest';
import { CITIES } from './cities';
import { carPosition, cityStreets, deliveryRoute } from './streets';

describe('delivery streets', () => {
  it.each(CITIES)('connects every kitchen to every house in $name', (city) => {
    const { roads, kitchens, houses, police } = cityStreets(city);
    expect(police === null).toBe(city.policeSlot === null);
    for (const kitchen of [...kitchens, ...(police ? [police] : [])]) {
      for (const house of [...houses, ...(police && kitchen !== police ? [police] : [])]) {
        const route = deliveryRoute(roads, kitchen, house);
        expect(route.points[0]).toEqual(kitchen.from);
        expect(route.points.at(-1)).toEqual(house.from);
        const usedRoads = [...roads, kitchen, house];
        for (let i = 1; i < route.points.length; i++) {
          expect(
            usedRoads.some(({ from, to }) =>
              [route.points[i - 1], route.points[i]].every(
                ({ x, y }) =>
                  x >= Math.min(from.x, to.x) &&
                  x <= Math.max(from.x, to.x) &&
                  y >= Math.min(from.y, to.y) &&
                  y <= Math.max(from.y, to.y),
              ),
            ),
          ).toBe(true);
        }
      }
    }
  });

  it('uses the shorter street and turns onto the house driveway', () => {
    const roads = [
      { from: { x: 0, y: 0 }, to: { x: 100, y: 0 } },
      { from: { x: 0, y: 40 }, to: { x: 100, y: 40 } },
      { from: { x: 0, y: 0 }, to: { x: 0, y: 40 } },
      { from: { x: 100, y: 0 }, to: { x: 100, y: 40 } },
    ];
    const kitchen = { from: { x: 20, y: -10 }, to: { x: 20, y: 0 } };
    const house = { from: { x: 80, y: -10 }, to: { x: 80, y: 0 } };
    const route = deliveryRoute(roads, kitchen, house);
    expect(carPosition(route, 0)).toEqual({ x: 20, y: -10, angle: 90 });
    expect(carPosition(route, 0.5)).toEqual({ x: 50, y: 0, angle: 0 });
    expect(carPosition(route, 1)).toEqual({ x: 80, y: -10, angle: -90 });
  });
});
