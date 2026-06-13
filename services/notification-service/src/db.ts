import pg from "pg";
import { config } from "./config.js";

const { Pool } = pg;

export const pool = new Pool({ connectionString: config.databaseUrl });

/** A row as exposed by the REST API. */
export interface NotificationRow {
  code: string;
  title: string;
  ts: string;
  read: boolean;
}

/** Create the notifications table if it does not exist (called on startup). */
export async function initSchema(): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS notifications (
      id        SERIAL PRIMARY KEY,
      player_id UUID NOT NULL,
      code      TEXT NOT NULL,
      title     TEXT NOT NULL,
      read      BOOLEAN NOT NULL DEFAULT FALSE,
      ts        TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS notifications_player_ts_idx
      ON notifications (player_id, ts DESC);
  `);
}

/** Insert a notification produced from an achievement.events message. */
export async function insertNotification(
  playerId: string,
  code: string,
  title: string,
  ts: string,
): Promise<void> {
  await pool.query(
    `INSERT INTO notifications (player_id, code, title, ts)
     VALUES ($1, $2, $3, $4)`,
    [playerId, code, title, ts],
  );
}

/** Fetch a player's notifications ordered newest-first. */
export async function listNotifications(
  playerId: string,
): Promise<NotificationRow[]> {
  const result = await pool.query<NotificationRow>(
    `SELECT code, title, ts, read
       FROM notifications
      WHERE player_id = $1
      ORDER BY ts DESC`,
    [playerId],
  );
  return result.rows;
}
