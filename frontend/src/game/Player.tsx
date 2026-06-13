import { useFrame, useThree } from '@react-three/fiber';
import { useRef } from 'react';
import { Group, Vector3 } from 'three';
import type { Level, Vec3 } from '../levels/types';
import { Gopher } from './Gopher';
import {
  AABB,
  boxFromCenter,
  GRAVITY,
  JUMP_VELOCITY,
  MOVE_SPEED,
  overlaps,
  PLAYER_SIZE,
} from './physics';
import { useKeyboard } from './useKeyboard';

const COIN_RADIUS = 1.0;
const ENEMY_RADIUS = 1.0;
const GOAL_RADIUS = 1.6;

interface PlayerProps {
  level: Level;
  // live platform centers (index-aligned with level.platforms), updated each frame.
  platformCenters: React.MutableRefObject<Vec3[]>;
  enemyCenters: React.MutableRefObject<Vec3[]>;
  coinCollected: boolean[];
  enemyDefeated: boolean[];
  onCoin: (i: number) => void;
  onStomp: (i: number) => void;
  onGoal: () => void;
  onDeath: () => void;
}

// Owns kinematic physics for the gopher, follow-camera, and collision events.
export function Player({
  level,
  platformCenters,
  enemyCenters,
  coinCollected,
  enemyDefeated,
  onCoin,
  onStomp,
  onGoal,
  onDeath,
}: PlayerProps) {
  const group = useRef<Group>(null);
  const input = useKeyboard();
  const { camera } = useThree();

  // mutable physics state (refs to avoid re-renders)
  const pos = useRef<Vec3>([...level.spawn]);
  const vel = useRef<Vec3>([0, 0, 0]);
  const onGround = useRef(false);
  const groundPlatform = useRef<number>(-1); // index of platform we're standing on
  const facing = useRef(0); // yaw for the gopher mesh
  const finished = useRef(false); // guards goal/death from firing twice
  const camInit = useRef(false);
  const ridePrev = useRef<Vec3 | null>(null); // platform center last frame (ride-along)

  useFrame((_, rawDelta) => {
    if (!group.current || finished.current) return;
    const delta = Math.min(rawDelta, 1 / 30); // clamp to avoid tunneling on lag

    const i = input.current;
    // --- horizontal intent (camera-relative is overkill; world axes are fine
    // since the camera trails directly behind on -Z and looks toward +Z) ---
    let dx = 0;
    let dz = 0;
    if (i.forward) dz += 1;
    if (i.back) dz -= 1;
    if (i.left) dx += 1;
    if (i.right) dx -= 1;
    const len = Math.hypot(dx, dz);
    if (len > 0) {
      dx /= len;
      dz /= len;
      facing.current = Math.atan2(dx, dz);
    }
    vel.current[0] = dx * MOVE_SPEED;
    vel.current[2] = dz * MOVE_SPEED;

    // --- jump ---
    if (i.jump && onGround.current) {
      vel.current[1] = JUMP_VELOCITY;
      onGround.current = false;
      groundPlatform.current = -1;
    }

    // --- gravity ---
    vel.current[1] += GRAVITY * delta;

    // If riding a moving platform, inherit its horizontal/vertical drift.
    if (onGround.current && groundPlatform.current >= 0) {
      const prev = ridePrev.current;
      const cur = platformCenters.current[groundPlatform.current];
      if (prev) {
        pos.current[0] += cur[0] - prev[0];
        pos.current[2] += cur[2] - prev[2];
        // vertical follow handled in collision resolve below
      }
    }

    // --- integrate + resolve per axis against platforms ---
    const platforms: AABB[] = level.platforms.map((p, idx) =>
      boxFromCenter(platformCenters.current[idx] ?? p.position, p.size),
    );

    // X axis
    pos.current[0] += vel.current[0] * delta;
    resolveAxis(0, platforms, level);
    // Z axis
    pos.current[2] += vel.current[2] * delta;
    resolveAxis(2, platforms, level);
    // Y axis
    onGround.current = false;
    groundPlatform.current = -1;
    pos.current[1] += vel.current[1] * delta;
    resolveYAxis(platforms);

    // remember platform centers for ride-along next frame
    ridePrev.current =
      groundPlatform.current >= 0
        ? ([...platformCenters.current[groundPlatform.current]] as Vec3)
        : null;

    // --- fall out of world ---
    if (pos.current[1] < level.killY) {
      finished.current = true;
      onDeath();
      return;
    }

    // --- apply to mesh ---
    group.current.position.set(pos.current[0], pos.current[1], pos.current[2]);
    group.current.rotation.y = facing.current;

    // --- coin pickups ---
    for (let c = 0; c < level.coins.length; c++) {
      if (coinCollected[c]) continue;
      if (dist(pos.current, level.coins[c].position) < COIN_RADIUS) onCoin(c);
    }

    // --- enemy interactions ---
    for (let e = 0; e < level.enemies.length; e++) {
      if (enemyDefeated[e]) continue;
      const ec = enemyCenters.current[e] ?? level.enemies[e].position;
      if (dist(pos.current, ec) < ENEMY_RADIUS) {
        const feetY = pos.current[1] - PLAYER_SIZE[1] / 2;
        // stomp if our feet are above the enemy's center and we're descending
        if (feetY > ec[1] && vel.current[1] <= 0.5) {
          onStomp(e);
          vel.current[1] = JUMP_VELOCITY * 0.6; // bounce
        } else {
          finished.current = true;
          onDeath();
          return;
        }
      }
    }

    // --- goal ---
    if (dist(pos.current, level.goal.position) < GOAL_RADIUS) {
      finished.current = true;
      onGoal();
      return;
    }

    // --- follow camera ---
    const desired = new Vector3(
      pos.current[0],
      pos.current[1] + 4,
      pos.current[2] - 9, // trail behind: camera sits on -Z and looks toward +Z (player moves +Z when going "forward")
    );
    if (!camInit.current) {
      camera.position.copy(desired);
      camInit.current = true;
    } else {
      camera.position.lerp(desired, 0.08);
    }
    camera.lookAt(pos.current[0], pos.current[1] + 1, pos.current[2]);
  });

  // --- axis resolvers (closures over pos/vel refs) ---
  function resolveAxis(axis: 0 | 2, platforms: AABB[], lvl: Level) {
    const box = boxFromCenter(pos.current, PLAYER_SIZE);
    for (let p = 0; p < platforms.length; p++) {
      if (!overlaps(box, platforms[p])) continue;
      const plat = platforms[p];
      if (vel.current[axis] > 0) {
        pos.current[axis] = plat.min[axis] - PLAYER_SIZE[axis] / 2 - 0.001;
      } else if (vel.current[axis] < 0) {
        pos.current[axis] = plat.max[axis] + PLAYER_SIZE[axis] / 2 + 0.001;
      }
      vel.current[axis] = 0;
      void lvl;
      return;
    }
  }

  function resolveYAxis(platforms: AABB[]) {
    const box = boxFromCenter(pos.current, PLAYER_SIZE);
    for (let p = 0; p < platforms.length; p++) {
      if (!overlaps(box, platforms[p])) continue;
      const plat = platforms[p];
      if (vel.current[1] <= 0) {
        // landing on top
        pos.current[1] = plat.max[1] + PLAYER_SIZE[1] / 2 + 0.001;
        vel.current[1] = 0;
        onGround.current = true;
        groundPlatform.current = p;
      } else {
        // bonk head
        pos.current[1] = plat.min[1] - PLAYER_SIZE[1] / 2 - 0.001;
        vel.current[1] = 0;
      }
      return;
    }
  }

  return (
    <group ref={group} position={level.spawn}>
      <Gopher />
    </group>
  );
}

function dist(a: Vec3, b: Vec3): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}
