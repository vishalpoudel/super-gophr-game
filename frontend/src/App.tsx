import { useEffect, useState } from 'react';
import { AuthScreen } from './components/AuthScreen';
import { GameView } from './components/GameView';
import { Leaderboard } from './components/Leaderboard';
import { MainMenu } from './components/MainMenu';
import { useAuthStore } from './store/authStore';
import { useGameStore } from './store/gameStore';

type Route = 'menu' | 'game' | 'leaderboard';

export default function App() {
  const user = useAuthStore((s) => s.user);
  const loading = useAuthStore((s) => s.loading);
  const restore = useAuthStore((s) => s.restore);

  const startGame = useGameStore((s) => s.startGame);

  const [route, setRoute] = useState<Route>('menu');

  useEffect(() => {
    void restore();
  }, [restore]);

  if (loading) {
    return (
      <div className="screen">
        <div className="card">
          <p className="muted">Loading…</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthScreen />;
  }

  if (route === 'game') {
    return <GameView onExit={() => setRoute('menu')} />;
  }

  if (route === 'leaderboard') {
    return <Leaderboard onBack={() => setRoute('menu')} />;
  }

  return (
    <MainMenu
      onPlay={async () => {
        await startGame();
        if (useGameStore.getState().phase === 'playing') setRoute('game');
      }}
      onLeaderboard={() => setRoute('leaderboard')}
    />
  );
}
