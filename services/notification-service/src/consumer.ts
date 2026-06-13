import { Kafka, type Consumer } from "kafkajs";
import { config } from "./config.js";
import { insertNotification } from "./db.js";

/** achievement.events schema (docs/CONTRACT.md). */
interface AchievementEvent {
  player_id: string;
  username?: string;
  code: string;
  title: string;
  ts: string;
}

const kafka = new Kafka({
  clientId: "notification-service",
  brokers: config.kafkaBrokers,
});

let consumer: Consumer | null = null;

/** Start consuming achievement.events and persisting them to Postgres. */
export async function startConsumer(): Promise<void> {
  consumer = kafka.consumer({ groupId: config.kafkaGroupId });
  await consumer.connect();
  await consumer.subscribe({
    topic: config.achievementTopic,
    fromBeginning: true,
  });

  await consumer.run({
    eachMessage: async ({ message }) => {
      const raw = message.value?.toString();
      if (!raw) return;

      let event: AchievementEvent;
      try {
        event = JSON.parse(raw) as AchievementEvent;
      } catch (err) {
        console.error("failed to parse achievement.events message", err);
        return;
      }

      if (!event.player_id || !event.code) {
        console.warn("achievement.events missing player_id/code; skipping");
        return;
      }

      const ts = event.ts ?? new Date().toISOString();
      try {
        await insertNotification(event.player_id, event.code, event.title ?? event.code, ts);
        console.log(
          JSON.stringify({
            level: "info",
            msg: "stored notification",
            player_id: event.player_id,
            code: event.code,
          }),
        );
      } catch (err) {
        console.error("failed to insert notification", err);
      }
    },
  });

  console.log(`consuming ${config.achievementTopic} as ${config.kafkaGroupId}`);
}

/** Disconnect the consumer (graceful shutdown). */
export async function stopConsumer(): Promise<void> {
  if (consumer) {
    await consumer.disconnect();
    consumer = null;
  }
}
