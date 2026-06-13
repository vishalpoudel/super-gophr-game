import type { Server } from "node:http";
import { config } from "./config.js";
import { initSchema, pool } from "./db.js";
import { startConsumer, stopConsumer } from "./consumer.js";
import { createApp } from "./server.js";

async function main(): Promise<void> {
  await initSchema();
  console.log("notifications schema ready");

  const app = createApp();
  const server: Server = app.listen(config.port, "0.0.0.0", () => {
    console.log(`notification-service listening on 0.0.0.0:${config.port}`);
  });

  // Start the Kafka consumer after the HTTP server is up.
  await startConsumer();

  let shuttingDown = false;
  const shutdown = async (signal: string): Promise<void> => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`received ${signal}, shutting down`);

    server.close();
    try {
      await stopConsumer();
    } catch (err) {
      console.error("error stopping consumer", err);
    }
    try {
      await pool.end();
    } catch (err) {
      console.error("error closing pg pool", err);
    }
    process.exit(0);
  };

  process.on("SIGTERM", () => void shutdown("SIGTERM"));
  process.on("SIGINT", () => void shutdown("SIGINT"));
}

main().catch((err) => {
  console.error("fatal startup error", err);
  process.exit(1);
});
