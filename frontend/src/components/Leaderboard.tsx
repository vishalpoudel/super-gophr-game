import { useEffect, useState } from 'react';
import * as apiEndpoints from '../api/endpoints';
import type { LeaderboardEntry, Notification, Profile } from '../api/types';

interface Props {
  onBack: () => void;
}

// Leaderboard + player profile + achievements/notifications.
export function Leaderboard({ onBack }: Props) {
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [lb, prof, notifs] = await Promise.allSettled([
          apiEndpoints.getLeaderboard('all', 20),
          apiEndpoints.getProfile(),
          apiEndpoints.getNotifications(),
        ]);
        if (cancelled) return;
        if (lb.status === 'fulfilled') setEntries(lb.value);
        if (prof.status === 'fulfilled') setProfile(prof.value);
        if (notifs.status === 'fulfilled') setNotifications(notifs.value);
        if (lb.status === 'rejected' && prof.status === 'rejected') {
          setError('Could not load leaderboard data.');
        }
      } catch {
        if (!cancelled) setError('Could not load leaderboard data.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="screen leaderboard-screen">
      <div className="card wide">
        <div className="lb-header">
          <h1 className="title small">🏆 Leaderboard</h1>
          <button className="btn ghost" onClick={onBack} type="button">
            ← Back
          </button>
        </div>

        {loading && <p className="muted">Loading…</p>}
        {error && <div className="error">{error}</div>}

        {profile && (
          <div className="profile-strip">
            <div>
              <span className="hud-label">You</span>
              <strong>{profile.username}</strong>
            </div>
            <div>
              <span className="hud-label">Total Score</span>
              <strong>{profile.total_score.toLocaleString()}</strong>
            </div>
            <div>
              <span className="hud-label">Games</span>
              <strong>{profile.games_played}</strong>
            </div>
            <div>
              <span className="hud-label">Levels Cleared</span>
              <strong>{profile.levels_completed}</strong>
            </div>
            <div>
              <span className="hud-label">Best Level</span>
              <strong>{profile.best_level}</strong>
            </div>
          </div>
        )}

        <div className="lb-grid">
          <div className="lb-table-wrap">
            <table className="lb-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Player</th>
                  <th className="num">Score</th>
                </tr>
              </thead>
              <tbody>
                {entries.length === 0 && !loading && (
                  <tr>
                    <td colSpan={3} className="muted">
                      No scores yet — be the first!
                    </td>
                  </tr>
                )}
                {entries.map((e) => (
                  <tr key={e.player_id}>
                    <td>{e.rank}</td>
                    <td>{e.username}</td>
                    <td className="num">{e.score.toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="achievements">
            <h2>Achievements</h2>
            {notifications.length === 0 && (
              <p className="muted">No achievements yet. Go grab some coins!</p>
            )}
            <ul>
              {notifications.map((n, i) => (
                <li key={`${n.code}-${i}`} className={n.read ? 'read' : 'unread'}>
                  <span className="badge">🏅</span>
                  <div>
                    <strong>{n.title || n.code}</strong>
                    <small>{new Date(n.ts).toLocaleString()}</small>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
