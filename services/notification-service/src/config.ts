/** Centralized config read from environment, per docs/CONTRACT.md. */
export const config = {
  port: Number(process.env.PORT ?? 8084),
  kafkaBrokers: (process.env.KAFKA_BROKERS ?? "kafka:9092")
    .split(",")
    .map((b) => b.trim())
    .filter(Boolean),
  databaseUrl:
    process.env.DATABASE_URL ??
    "postgres://postgres:postgres@postgres:5432/notificationdb?sslmode=disable",
  kafkaGroupId: "notification-service",
  achievementTopic: "achievement.events",
} as const;
