import { useGameStore } from '../store/gameStore';
import { getLevel } from '../levels/levels';
import { GameCanvas } from './GameCanvas';
import { Hud } from './Hud';

interface Props {
  onExit: () => void; // return to main menu
}

// The in-game view: 3D canvas + HUD + end-of-state overlays.
export function GameView({ onExit }: Props) {
  const phase = useGameStore((s) => s.phase);
  const score = useGameStore((s) => s.score);
  const level = useGameStore((s) => s.level);
  const nextLevel = useGameStore((s) => s.nextLevel);
  const startGame = useGameStore((s) => s.startGame);
  const backToMenu = useGameStore((s) => s.backToMenu);

  const levelData = getLevel(level);

  const goMenu = () => {
    backToMenu();
    onExit();
  };

  return (
    <div className="game-view">
      <GameCanvas />
      <Hud />

      {phase === 'levelComplete' && (
        <Overlay>
          <h2>Level {level} Cleared!</h2>
          <p className="big-score">Score: {score.toLocaleString()}</p>
          <p className="muted">Up next: {getLevel(level + 1).name}</p>
          <button className="btn primary big" onClick={() => void nextLevel()} type="button">
            Next Level →
          </button>
        </Overlay>
      )}

      {phase === 'won' && (
        <Overlay>
          <h2>🎉 You Win!</h2>
          <p className="muted">You cleared all three worlds of Super Gopher Bros.</p>
          <p className="big-score">Final Score: {score.toLocaleString()}</p>
          <button className="btn primary big" onClick={goMenu} type="button">
            Back to Menu
          </button>
        </Overlay>
      )}

      {phase === 'gameover' && (
        <Overlay>
          <h2>Game Over</h2>
          <p className="muted">The gopher ran out of lives.</p>
          <p className="big-score">Score: {score.toLocaleString()}</p>
          <div className="overlay-buttons">
            <button className="btn primary" onClick={() => void startGame()} type="button">
              Play Again
            </button>
            <button className="btn ghost" onClick={goMenu} type="button">
              Main Menu
            </button>
          </div>
        </Overlay>
      )}

      {phase === 'playing' && (
        <button className="btn ghost exit-btn" onClick={goMenu} type="button">
          ✕ Quit
        </button>
      )}

      <div className="level-banner">{levelData.name}</div>
    </div>
  );
}

function Overlay({ children }: { children: React.ReactNode }) {
  return (
    <div className="overlay">
      <div className="overlay-card">{children}</div>
    </div>
  );
}
