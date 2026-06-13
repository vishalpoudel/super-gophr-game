# syntax=docker/dockerfile:1

# ----- build stage -----
# We DYNAMICALLY link against the system librdkafka rather than building it from
# source. We install librdkafka-dev (headers + .so) plus build-essential/cmake.
# rdkafka's default features detect the system library via pkg-config.
FROM rust:1-bookworm AS build

RUN apt-get update \
    && apt-get install -y --no-install-recommends \
        build-essential \
        cmake \
        pkg-config \
        librdkafka-dev \
        libssl-dev \
        libsasl2-dev \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Cache dependency builds: copy manifests first, build a stub, then real sources.
COPY Cargo.toml ./
RUN mkdir src && echo 'fn main() {}' > src/main.rs \
    && cargo build --release \
    && rm -rf src

COPY src ./src
# Touch so cargo rebuilds the real binary (stub main.rs was newer).
RUN touch src/main.rs && cargo build --release

# ----- runtime stage -----
FROM debian:bookworm-slim AS runtime

RUN apt-get update \
    && apt-get install -y --no-install-recommends \
        librdkafka1 \
        libssl3 \
        libsasl2-2 \
        ca-certificates \
    && rm -rf /var/lib/apt/lists/* \
    && useradd --system --uid 10001 --no-create-home appuser

COPY --from=build /app/target/release/supergopherbros-scoring /usr/local/bin/scoring-service

ENV KAFKA_BROKERS=kafka:9092 \
    RUST_LOG=info

USER appuser
EXPOSE 8083

ENTRYPOINT ["/usr/local/bin/scoring-service"]
