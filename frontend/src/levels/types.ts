// A level is pure data consumed by the renderer and the physics step.
// Coordinates: X = right, Y = up, Z = forward/back. Sizes are full extents.

export type Vec3 = [number, number, number];

export interface PlatformDef {
  position: Vec3; // center of the box
  size: Vec3; // full width/height/depth
  color: string;
  /** Optional horizontal patrol: platform oscillates between position and position+move. */
  move?: { axis: 'x' | 'y' | 'z'; range: number; speed: number };
}

export interface CoinDef {
  position: Vec3;
}

export interface EnemyDef {
  position: Vec3; // start position (center)
  axis: 'x' | 'z'; // patrol axis
  range: number; // half-distance patrolled from start
  speed: number; // units / second
}

export interface GoalDef {
  position: Vec3;
}

export interface LevelTheme {
  background: string; // skybox / clear color
  fog: string;
  ground: string;
  ambient: number; // ambient light intensity
  sun: string; // directional light color
}

export interface Level {
  id: number;
  name: string;
  theme: LevelTheme;
  spawn: Vec3;
  platforms: PlatformDef[];
  coins: CoinDef[];
  enemies: EnemyDef[];
  goal: GoalDef;
  /** Y below which the player is considered to have fallen out of the world. */
  killY: number;
}
