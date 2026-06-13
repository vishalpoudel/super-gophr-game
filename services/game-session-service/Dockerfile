# syntax=docker/dockerfile:1

# ---- build stage ----
FROM golang:1.26-alpine AS build

WORKDIR /src

# Cache dependencies first.
COPY go.mod go.sum ./
RUN go mod download

# Build the statically-linked binary.
COPY . .
RUN CGO_ENABLED=0 GOOS=linux go build -trimpath -ldflags="-s -w" -o /out/game-session-service .

# ---- runtime stage ----
FROM gcr.io/distroless/static-debian12:nonroot

WORKDIR /

COPY --from=build /out/game-session-service /game-session-service

# Non-root user provided by the distroless:nonroot image (uid 65532).
USER nonroot:nonroot

EXPOSE 8082

ENTRYPOINT ["/game-session-service"]
