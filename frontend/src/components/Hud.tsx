import { useGameStore } from '../store/gameStore';
import { getLevel } from '../levels/levels';

// Overlay HUD: score, coins, level name, lives.
export function Hud() {
  const score = useGameStore((s) => s.score);
  const coins = useGameStore((s) => s.coins);
  const lives = useGameStore((s) => s.lives);
  const level = useGameStore((s) => s.level);
  const levelData = getLevel(level);

  return (
    <div className="hud">
      <div className="hud-item">
        <span className="hud-label">Score</span>
        <span className="hud-value">{score.toLocaleString()}</span>
      </div>
      <div className="hud-item">
        <span className="hud-label">Coins</span>
        <span className="hud-value">🪙 {coins}</span>
      </div>
      <div className="hud-item hud-level">
        <span className="hud-label">Level {level}</span>
        <span className="hud-value">{levelData.name}</span>
      </div>
      <div className="hud-item">
        <span className="hud-label">Lives</span>
        <span className="hud-value">{'❤️'.repeat(lives) || '—'}</span>
      </div>
    </div>
  );
}
