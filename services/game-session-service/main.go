// Command game-session-service is the Super Gopher Bros game session microservice.
//
// It sits behind the api-gateway (which injects X-Player-Id and X-Username
// headers) and exposes endpoints to create stateless game sessions and to
// record game events. Game events are produced to the Kafka topic
// "game.events" for consumption by the scoring-service.
package main

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"

	"github.com/segmentio/kafka-go"
)

const (
	defaultPort         = "8082"
	defaultKafkaBrokers = "kafka:9092"
	gameEventsTopic     = "game.events"
)

func main() {
	logger := slog.New(slog.NewJSONHandler(os.Stdout, &slog.HandlerOptions{
		Level: slog.LevelInfo,
	}))
	slog.SetDefault(logger)

	port := getenv("PORT", defaultPort)
	brokers := splitBrokers(getenv("KAFKA_BROKERS", defaultKafkaBrokers))

	writer := &kafka.Writer{
		Addr:                   kafka.TCP(brokers...),
		Topic:                  gameEventsTopic,
		Balancer:               &kafka.Hash{},
		AllowAutoTopicCreation: true,
		RequiredAcks:           kafka.RequireAll,
	}

	producer := &eventProducer{writer: writer, logger: logger}

	srv := &http.Server{
		Addr:              ":" + port,
		Handler:           newServer(producer, logger),
		ReadHeaderTimeout: 5 * time.Second,
	}

	// Graceful shutdown on SIGINT/SIGTERM.
	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()

	go func() {
		logger.Info("starting game-session-service",
			"port", port,
			"kafka_brokers", brokers,
			"topic", gameEventsTopic,
		)
		if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			logger.Error("http server error", "err", err)
			stop()
		}
	}()

	<-ctx.Done()
	logger.Info("shutdown signal received, draining")

	shutdownCtx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()

	if err := srv.Shutdown(shutdownCtx); err != nil {
		logger.Error("http server shutdown error", "err", err)
	}
	if err := writer.Close(); err != nil {
		logger.Error("kafka writer close error", "err", err)
	}
	logger.Info("shutdown complete")
}

func getenv(key, fallback string) string {
	if v, ok := os.LookupEnv(key); ok && v != "" {
		return v
	}
	return fallback
}

// splitBrokers parses a comma-separated broker list into individual addresses.
func splitBrokers(raw string) []string {
	parts := strings.Split(raw, ",")
	brokers := make([]string, 0, len(parts))
	for _, p := range parts {
		if b := strings.TrimSpace(p); b != "" {
			brokers = append(brokers, b)
		}
	}
	if len(brokers) == 0 {
		return []string{defaultKafkaBrokers}
	}
	return brokers
}
