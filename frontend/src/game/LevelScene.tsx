import { Sky, Stars } from '@react-three/drei';
import { useMemo, useRef, useState } from 'react';
import type { Level, Vec3 } from '../levels/types';
import { Coin } from './Coin';
import { Enemy } from './Enemy';
import { GoalFlag } from './GoalFlag';
import { Platform } from './Platform';
import { Player } from './Player';

interface Props {
  level: Level;
  onCoin: () => void;
  onStomp: () => void;
  onGoal: () => void;
  onDeath: () => void;
}

// Renders one level's world and holds per-run mutable state (which coins are
// collected, which enemies are defeated, and live positions of moving objects).
export function LevelScene({ level, onCoin, onStomp, onGoal, onDeath }: Props) {
  const [coinCollected, setCoinCollected] = useState<boolean[]>(() =>
    level.coins.map(() => false),
  );
  const [enemyDefeated, setEnemyDefeated] = useState<boolean[]>(() =>
    level.enemies.map(() => false),
  );

  // live centers for moving platforms & enemies, written by their components each frame
  const platformCenters = useRef<Vec3[]>(level.platforms.map((p) => [...p.position]));
  const enemyCenters = useRef<Vec3[]>(level.enemies.map((e) => [...e.position]));

  const theme = level.theme;

  const handleCoin = (i: number) => {
    setCoinCollected((prev) => {
      if (prev[i]) return prev;
      const next = [...prev];
      next[i] = true;
      onCoin();
      return next;
    });
  };

  const handleStomp = (i: number) => {
    setEnemyDefeated((prev) => {
      if (prev[i]) return prev;
      const next = [...prev];
      next[i] = true;
      onStomp();
      return next;
    });
  };

  const isCavern = level.id === 2;

  const lights = useMemo(
    () => (
      <>
        <ambientLight intensity={theme.ambient} />
        <directionalLight
          position={[10, 20, 5]}
          intensity={1.1}
          color={theme.sun}
          castShadow
          shadow-mapSize-width={1024}
          shadow-mapSize-height={1024}
        />
        <hemisphereLight args={[theme.sun, theme.ground, 0.4]} />
      </>
    ),
    [theme.ambient, theme.sun, theme.ground],
  );

  return (
    <>
      <color attach="background" args={[theme.background]} />
      <fog attach="fog" args={[theme.fog, 25, 90]} />
      {lights}

      {/* sky themes per level */}
      {level.id === 1 && <Sky sunPosition={[10, 8, 5]} turbidity={3} />}
      {isCavern && <Stars radius={60} depth={40} count={1500} factor={3} fade />}

      {level.platforms.map((p, idx) => (
        <Platform
          key={idx}
          def={p}
          onUpdate={(c) => {
            platformCenters.current[idx] = c;
          }}
        />
      ))}

      {level.coins.map((c, idx) => (
        <Coin key={idx} position={c.position} collected={coinCollected[idx]} />
      ))}

      {level.enemies.map((e, idx) => (
        <Enemy
          key={idx}
          def={e}
          defeated={enemyDefeated[idx]}
          onUpdate={(c) => {
            enemyCenters.current[idx] = c;
          }}
        />
      ))}

      <GoalFlag position={level.goal.position} />

      <Player
        level={level}
        platformCenters={platformCenters}
        enemyCenters={enemyCenters}
        coinCollected={coinCollected}
        enemyDefeated={enemyDefeated}
        onCoin={handleCoin}
        onStomp={handleStomp}
        onGoal={onGoal}
        onDeath={onDeath}
      />
    </>
  );
}
