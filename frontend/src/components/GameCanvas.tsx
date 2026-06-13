import { Canvas } from '@react-three/fiber';
import { useGameStore } from '../store/gameStore';
import { getLevel } from '../levels/levels';
import { LevelScene } from '../game/LevelScene';

// Hosts the react-three-fiber Canvas. Remounts the scene whenever runKey
// changes (respawn / next level) so all per-run state resets cleanly.
export function GameCanvas() {
  const level = useGameStore((s) => s.level);
  const runKey = useGameStore((s) => s.runKey);
  const collectCoin = useGameStore((s) => s.collectCoin);
  const stompEnemy = useGameStore((s) => s.stompEnemy);
  const reachGoal = useGameStore((s) => s.reachGoal);
  const die = useGameStore((s) => s.die);

  const levelData = getLevel(level);

  return (
    <Canvas shadows camera={{ fov: 60, position: [0, 6, -9] }} dpr={[1, 2]}>
      <LevelScene
        key={`${level}-${runKey}`}
        level={levelData}
        onCoin={collectCoin}
        onStomp={stompEnemy}
        onGoal={() => void reachGoal()}
        onDeath={() => void die()}
      />
    </Canvas>
  );
}
