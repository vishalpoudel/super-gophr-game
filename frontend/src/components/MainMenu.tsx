import { useAuthStore } from '../store/authStore';
import { useGameStore } from '../store/gameStore';

interface Props {
  onPlay: () => void;
  onLeaderboard: () => void;
}

// Main menu: Play / Leaderboard / Logout.
export function MainMenu({ onPlay, onLeaderboard }: Props) {
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const error = useGameStore((s) => s.error);

  return (
    <div className="screen menu-screen">
      <div className="card">
        <h1 className="title">
          Super <span className="accent">Gopher</span> Bros
        </h1>
        <p className="subtitle">Welcome back, {user?.username ?? 'player'}!</p>

        {error && <div className="error">{error}</div>}

        <div className="menu-buttons">
          <button className="btn primary big" onClick={onPlay} type="button">
            ▶ Play
          </button>
          <button className="btn" onClick={onLeaderboard} type="button">
            🏆 Leaderboard
          </button>
          <button className="btn ghost" onClick={logout} type="button">
            Log out
          </button>
        </div>

        <div className="controls-hint">
          <strong>Controls:</strong> WASD / Arrows to move · Space to jump · Stomp enemies,
          grab coins, reach the flag.
        </div>
      </div>
    </div>
  );
}
