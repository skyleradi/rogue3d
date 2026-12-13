// The run map: 14 rows of rooms, branching, ending in a boss. A row is a slice of
// the run's path, so the map view can lay the rows out as a road you climb and the
// player always sees which rooms their current edges reach.
import { makeRng } from './rng.js';

export const MAP_ROWS = 14;

const LAYOUT = [
  { rows: 3, cols: 3 },
  { rows: 4, cols: 4 },
  { rows: 5, cols: 4 },
  { rows: 6, cols: 3 },
  { rows: 7, cols: 3 },
  { rows: 8, cols: 4 },
  { rows: 9, cols: 4 },
  { rows: 10, cols: 3 },
  { rows: 11, cols: 3 },
  { rows: 12, cols: 4 },
  { rows: 13, cols: 4 },
];

export function buildMap(seed) {
  const rng = makeRng(seed);
  const nodes = [];
  const byRow = [];
  for (let row = 0; row < MAP_ROWS; row++) {
    const spec = LAYOUT.find((s) => s.rows === row);
    const count = row === 0 ? 1 : row === MAP_ROWS - 1 ? 1 : spec ? spec.cols : 3;
    const rowNodes = [];
    for (let col = 0; col < count; col++) {
      const node = { id: `r${row}c${col}`, row, col, count, type: 'fight', next: [], visited: false };
      if (row === MAP_ROWS - 1) node.type = 'boss';
      else if (row === 0) node.type = 'fight';
      else if (row >= 4 && rng.next() < 0.12) node.type = 'elite';
      else if (row >= 3 && rng.next() < 0.14) node.type = 'rest';
      else if (row >= 3 && rng.next() < 0.10) node.type = 'shop';
      else if (row >= 2 && rng.next() < 0.10) node.type = 'chest';
      rowNodes.push(node);
      nodes.push(node);
    }
    byRow.push(rowNodes);
  }
  // Edges: each room reaches one or two rooms in the next row, kept near its own
  // column so the drawn road never crosses itself into a knot.
  for (let row = 0; row < MAP_ROWS - 1; row++) {
    const here = byRow[row];
    const next = byRow[row + 1];
    for (let i = 0; i < here.length; i++) {
      const node = here[i];
      const centre = here.length === 1 ? Math.floor(next.length / 2) : Math.round((i / Math.max(1, here.length - 1)) * (next.length - 1));
      const targets = new Set([Math.max(0, Math.min(next.length - 1, centre))]);
      if (next.length > 1 && rng.next() < 0.55) {
        const alt = Math.max(0, Math.min(next.length - 1, centre + (rng.next() < 0.5 ? -1 : 1)));
        targets.add(alt);
      }
      node.next = [...targets].map((c) => next[c].id);
    }
    // Every room in the next row must be reachable, or the road has a dead branch.
    for (let j = 0; j < next.length; j++) {
      const reachable = here.some((n) => n.next.includes(next[j].id));
      if (!reachable) {
        const donor = here[Math.min(here.length - 1, Math.round((j / Math.max(1, next.length - 1)) * (here.length - 1)))];
        donor.next.push(next[j].id);
      }
    }
  }
  const index = new Map(nodes.map((n) => [n.id, n]));
  return { nodes, byRow, index, start: byRow[0][0].id };
}

export function nodeById(map, id) {
  return map.index.get(id);
}

export function roomLabel(type) {
  return { fight: 'Skirmish', elite: 'Elite', rest: 'Ember Rest', shop: 'Peddler', chest: 'Cache', boss: 'The Crown' }[type] || type;
}
