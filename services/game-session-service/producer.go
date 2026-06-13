package main

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"

	"github.com/segmentio/kafka-go"
)

// eventProducer publishes game events to Kafka, keyed by session_id.
type eventProducer struct {
	writer *kafka.Writer
	logger *slog.Logger
}

// Produce marshals the event and writes it to the configured topic, using the
// session id as the message key so all events for a session land on the same
// partition (preserving per-session ordering for the scoring-service).
func (p *eventProducer) Produce(ctx context.Context, key string, event gameEvent) error {
	value, err := json.Marshal(event)
	if err != nil {
		return fmt.Errorf("marshal game event: %w", err)
	}

	msg := kafka.Message{
		Key:   []byte(key),
		Value: value,
	}

	if err := p.writer.WriteMessages(ctx, msg); err != nil {
		return fmt.Errorf("write kafka message: %w", err)
	}
	return nil
}
