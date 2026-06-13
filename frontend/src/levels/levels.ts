import type { Level } from './types';

// ---------------------------------------------------------------------------
// Level 1 — "Green Hills": gentle intro. One continuous-ish path of platforms,
// a few coins, two slow enemies. Easy to learn the controls.
// ---------------------------------------------------------------------------
const level1: Level = {
  id: 1,
  name: 'Green Hills',
  theme: {
    background: '#87ceeb',
    fog: '#bfe6ff',
    ground: '#5fbf5f',
    ambient: 0.85,
    sun: '#fffbe0',
  },
  spawn: [0, 2, 0],
  killY: -12,
  platforms: [
    { position: [0, 0, 0], size: [10, 1, 10], color: '#5fbf5f' },
    { position: [0, 0, 12], size: [8, 1, 8], color: '#54b454' },
    { position: [0, 1.5, 22], size: [6, 1, 6], color: '#49a849' },
    { position: [0, 3, 32], size: [6, 1, 6], color: '#3f9c3f' },
    { position: [-6, 4.5, 42], size: [6, 1, 6], color: '#379037' },
    { position: [0, 6, 52], size: [10, 1, 10], color: '#5fbf5f' },
  ],
  coins: [
    { position: [0, 2, 12] },
    { position: [0, 3.5, 22] },
    { position: [0, 5, 32] },
    { position: [-6, 6.5, 42] },
    { position: [2, 8, 52] },
    { position: [-2, 8, 52] },
  ],
  enemies: [
    { position: [0, 1.4, 12], axis: 'x', range: 3, speed: 1.5 },
    { position: [0, 7.4, 52], axis: 'x', range: 4, speed: 2 },
  ],
  goal: { position: [0, 7, 56] },
};

// ---------------------------------------------------------------------------
// Level 2 — "Cavern": gaps you must jump across + more enemies. Darker theme.
// ---------------------------------------------------------------------------
const level2: Level = {
  id: 2,
  name: 'Cavern',
  theme: {
    background: '#1a1326',
    fog: '#2a1f3d',
    ground: '#4a3b5c',
    ambient: 0.45,
    sun: '#b08cff',
  },
  spawn: [0, 2, 0],
  killY: -16,
  platforms: [
    { position: [0, 0, 0], size: [8, 1, 8], color: '#4a3b5c' },
    { position: [0, 0, 11], size: [4, 1, 4], color: '#3f3350' },
    { position: [5, 0.5, 18], size: [4, 1, 4], color: '#3f3350' },
    { position: [0, 1, 25], size: [4, 1, 4], color: '#3f3350' },
    { position: [-5, 1.5, 32], size: [4, 1, 4], color: '#3f3350' },
    { position: [0, 2, 39], size: [4, 1, 4], color: '#3f3350' },
    { position: [0, 2.5, 48], size: [4, 1, 4], color: '#3f3350' },
    { position: [0, 3, 58], size: [9, 1, 9], color: '#4a3b5c' },
  ],
  coins: [
    { position: [0, 2, 11] },
    { position: [5, 2.5, 18] },
    { position: [0, 3, 25] },
    { position: [-5, 3.5, 32] },
    { position: [0, 4, 39] },
    { position: [0, 4.5, 48] },
    { position: [2, 5, 58] },
    { position: [-2, 5, 58] },
  ],
  enemies: [
    { position: [0, 0.9, 11], axis: 'x', range: 1.2, speed: 2 },
    { position: [-5, 2.4, 32], axis: 'x', range: 1.2, speed: 2.2 },
    { position: [0, 3.4, 39], axis: 'x', range: 1.2, speed: 2.4 },
    { position: [0, 4.4, 58], axis: 'x', range: 3.5, speed: 2.6 },
  ],
  goal: { position: [0, 4, 62] },
};

// ---------------------------------------------------------------------------
// Level 3 — "Sky Castle": moving platforms + the most enemies. Bright sky-high.
// ---------------------------------------------------------------------------
const level3: Level = {
  id: 3,
  name: 'Sky Castle',
  theme: {
    background: '#ffd9a0',
    fog: '#ffe9cc',
    ground: '#d9c2a6',
    ambient: 0.7,
    sun: '#fff2d0',
  },
  spawn: [0, 2, 0],
  killY: -20,
  platforms: [
    { position: [0, 0, 0], size: [8, 1, 8], color: '#e0d0b8' },
    // moving platform along X
    {
      position: [0, 0.5, 11],
      size: [5, 1, 5],
      color: '#cdb89a',
      move: { axis: 'x', range: 5, speed: 1.6 },
    },
    { position: [0, 1, 21], size: [4, 1, 4], color: '#cdb89a' },
    // moving platform along Z
    {
      position: [-6, 2, 29],
      size: [5, 1, 5],
      color: '#cdb89a',
      move: { axis: 'z', range: 4, speed: 1.4 },
    },
    { position: [0, 3, 38], size: [4, 1, 4], color: '#cdb89a' },
    // vertical moving platform
    {
      position: [6, 3, 46],
      size: [5, 1, 5],
      color: '#cdb89a',
      move: { axis: 'y', range: 2.5, speed: 1.2 },
    },
    { position: [0, 4.5, 55], size: [10, 1, 10], color: '#e0d0b8' },
  ],
  coins: [
    { position: [0, 2, 11] },
    { position: [0, 3, 21] },
    { position: [-6, 4, 29] },
    { position: [0, 5, 38] },
    { position: [6, 5, 46] },
    { position: [3, 6.5, 55] },
    { position: [-3, 6.5, 55] },
    { position: [0, 6.5, 58] },
  ],
  enemies: [
    { position: [0, 1.9, 21], axis: 'x', range: 1.5, speed: 2.4 },
    { position: [0, 3.9, 38], axis: 'x', range: 1.5, speed: 2.6 },
    { position: [3, 5.4, 55], axis: 'x', range: 3, speed: 3 },
    { position: [-3, 5.4, 55], axis: 'z', range: 3, speed: 3 },
    { position: [0, 5.4, 52], axis: 'x', range: 4, speed: 3.2 },
  ],
  goal: { position: [0, 5.5, 59] },
};

export const LEVELS: Level[] = [level1, level2, level3];

export const TOTAL_LEVELS = LEVELS.length;

export function getLevel(id: number): Level {
  const lvl = LEVELS.find((l) => l.id === id);
  if (!lvl) throw new Error(`Unknown level id ${id}`);
  return lvl;
}
