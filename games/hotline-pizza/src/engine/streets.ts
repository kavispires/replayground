import { MAP_HEIGHT, MAP_WIDTH } from './constants';
import type { CityDefinition, DeliveryRoute, Point } from './types';

export interface Road {
  from: Point;
  to: Point;
}

const horizontal = (road: Road) => road.from.y === road.to.y;
const pointKey = ({ x, y }: Point) => `${x},${y}`;
const distance = (a: Point, b: Point) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
const within = (value: number, a: number, b: number) => value >= Math.min(a, b) && value <= Math.max(a, b);
const onRoad = ({ x, y }: Point, road: Road) =>
  within(x, road.from.x, road.to.x) && within(y, road.from.y, road.to.y);

function intersection(a: Road, b: Road): Point | undefined {
  if (horizontal(a) === horizontal(b)) return;
  const [h, v] = horizontal(a) ? [a, b] : [b, a];
  const point = { x: v.from.x, y: h.from.y };
  if (onRoad(point, h) && onRoad(point, v)) return point;
}

function verticalDriveway(x: number, y: number, streetY: number): Road {
  return { from: { x, y }, to: { x, y: streetY } };
}

function sideDriveway({ x, y }: Point, edge: number, streetX: number): Road {
  const curbY = y + 13;
  return { from: { x: x + Math.sign(streetX - x) * edge, y: curbY }, to: { x: streetX, y: curbY } };
}

function withPolice(city: CityDefinition, streets: { roads: Road[]; kitchens: Road[]; houses: Road[] }) {
  const station = city.policeSlot;
  if (!station) return { ...streets, police: null };
  const nearest = streets.roads
    .filter(horizontal)
    .filter((road) => within(station.x, road.from.x, road.to.x))
    .sort((a, b) => Math.abs(a.from.y - station.y) - Math.abs(b.from.y - station.y))[0];
  return { ...streets, police: verticalDriveway(station.x, station.y, nearest.from.y) };
}

export function cityStreets(city: CityDefinition) {
  return withPolice(city, layoutStreets(city));
}

function layoutStreets(city: CityDefinition) {
  const h = (y: number, start = 0, end = MAP_WIDTH): Road => ({ from: { x: start, y }, to: { x: end, y } });
  const v = (x: number, start = 0, end = MAP_HEIGHT): Road => ({ from: { x, y: start }, to: { x, y: end } });
  const { kitchenSlots, customerSlots, layoutTemplate } = city;
  switch (layoutTemplate) {
    case 'central_plaza': {
      const plazaStreet = kitchenSlots.length <= 3 ? 318 : 269;
      return {
        roads: [h(160), h(395), v(150), v(810), v(270, plazaStreet, 395), h(plazaStreet, 270, 685)],
        kitchens: kitchenSlots.map(({ x, y }) =>
          verticalDriveway(x, y + (y < plazaStreet ? 34 : -53), plazaStreet),
        ),
        houses: customerSlots.map((slot) => {
          if (slot.y < 160) return verticalDriveway(slot.x, slot.y + 29, 160);
          if (slot.y > 395) return verticalDriveway(slot.x, slot.y - 20, 395);
          return sideDriveway(slot, 26, slot.x < MAP_WIDTH / 2 ? 150 : 810);
        }),
      };
    }
    case 'twin_avenues':
      return {
        roads: [v(150), v(810), h(48), h(490), v(264, 48, 490), v(480, 135, 490), v(696, 48, 490)],
        kitchens: kitchenSlots.map((slot) => sideDriveway(slot, 41, slot.x < MAP_WIDTH / 2 ? 150 : 810)),
        houses: customerSlots.map((slot) =>
          sideDriveway(slot, 26, slot.x < 372 ? 264 : slot.x < 588 ? 480 : 696),
        ),
      };
    case 'bottom_boulevard':
      return {
        roads: [h(155), h(265), h(380), h(494), v(28), v(932)],
        kitchens: kitchenSlots.map(({ x, y }) => verticalDriveway(x, y + 34, 494)),
        houses: customerSlots.map(({ x, y }) =>
          verticalDriveway(x, y + 29, y < 155 ? 155 : y < 265 ? 265 : 380),
        ),
      };
  }
}

export function deliveryRoute(roads: Road[], kitchen: Road, house: Road): DeliveryRoute {
  const start = pointKey(kitchen.to);
  const end = pointKey(house.to);
  const graph = new Map<string, { point: Point; neighbors: Set<string> }>();
  const nodeAt = (point: Point) => {
    const key = pointKey(point);
    if (!graph.has(key)) graph.set(key, { point, neighbors: new Set() });
    return key;
  };

  for (const road of roads) {
    const points = [road.from, road.to, kitchen.to, house.to].filter((point) => onRoad(point, road));
    for (const other of roads) {
      const junction = intersection(road, other);
      if (junction) points.push(junction);
    }
    const ordered = points.sort((a, b) => a.x - b.x || a.y - b.y);
    const keys = [...new Set(ordered.map(nodeAt))];
    for (let i = 1; i < keys.length; i++) {
      graph.get(keys[i - 1])?.neighbors.add(keys[i]);
      graph.get(keys[i])?.neighbors.add(keys[i - 1]);
    }
  }

  const costs = new Map([[start, 0]]);
  const previous = new Map<string, string>();
  const unvisited = new Set(graph.keys());
  while (unvisited.size > 0) {
    let closest: string | undefined;
    let cost = Infinity;
    for (const key of unvisited) {
      const candidate = costs.get(key) ?? Infinity;
      if (candidate < cost) {
        closest = key;
        cost = candidate;
      }
    }
    if (closest === undefined || closest === end) break;
    unvisited.delete(closest);
    const current = graph.get(closest);
    if (!current) break;
    for (const key of current.neighbors) {
      const neighbor = graph.get(key);
      if (!neighbor) continue;
      const nextCost = cost + distance(current.point, neighbor.point);
      if (nextCost >= (costs.get(key) ?? Infinity)) continue;
      costs.set(key, nextCost);
      previous.set(key, closest);
    }
  }

  const length = costs.get(end);
  if (length === undefined || !graph.has(end))
    throw new Error('Delivery driveways must connect to the street network');
  const points = [house.from, house.to];
  for (let key = previous.get(end); key !== undefined; key = previous.get(key)) {
    const node = graph.get(key);
    if (node) points.push(node.point);
  }
  points.push(kitchen.from);
  return {
    points: points.reverse(),
    length: length + distance(kitchen.from, kitchen.to) + distance(house.from, house.to),
  };
}

export function carPosition({ points, length }: DeliveryRoute, progress: number) {
  let remaining = length * Math.min(1, Math.max(0, progress));
  for (let i = 1; i < points.length; i++) {
    const from = points[i - 1];
    const to = points[i];
    const segment = distance(from, to);
    if (remaining < segment || i === points.length - 1) {
      const t = segment === 0 ? 1 : Math.min(1, remaining / segment);
      return {
        x: from.x + (to.x - from.x) * t,
        y: from.y + (to.y - from.y) * t,
        angle: (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI,
      };
    }
    remaining -= segment;
  }
  throw new Error('A delivery route must include a start and a destination');
}
