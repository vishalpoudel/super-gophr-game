import type { Vec3 } from '../levels/types';

// Lightweight AABB helpers for kinematic collision. We treat the player as an
// axis-aligned box and resolve against platform boxes one axis at a time.

export interface AABB {
  min: Vec3;
  max: Vec3;
}

export function boxFromCenter(center: Vec3, size: Vec3): AABB {
  const hx = size[0] / 2;
  const hy = size[1] / 2;
  const hz = size[2] / 2;
  return {
    min: [center[0] - hx, center[1] - hy, center[2] - hz],
    max: [center[0] + hx, center[1] + hy, center[2] + hz],
  };
}

export function overlaps(a: AABB, b: AABB): boolean {
  return (
    a.min[0] < b.max[0] &&
    a.max[0] > b.min[0] &&
    a.min[1] < b.max[1] &&
    a.max[1] > b.min[1] &&
    a.min[2] < b.max[2] &&
    a.max[2] > b.min[2]
  );
}

export const GRAVITY = -30; // units / s^2
export const JUMP_VELOCITY = 12;
export const MOVE_SPEED = 8; // units / s
export const PLAYER_SIZE: Vec3 = [1, 1.6, 1];
