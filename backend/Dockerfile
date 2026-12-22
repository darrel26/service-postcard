# syntax=docker/dockerfile:1.7

# ==========================================
# Stage 1: Build static Go 1.26 binary
# ==========================================
FROM golang:1.27-alpine AS builder

WORKDIR /src

# Download dependencies first for optimal layer caching
COPY go.mod go.sum ./
RUN go mod download

COPY cmd/ ./cmd/
COPY internal/ ./internal/
COPY etc/ ./etc/

ARG TARGETOS=linux
ARG TARGETARCH=amd64

RUN CGO_ENABLED=0 GOOS=${TARGETOS} GOARCH=${TARGETARCH} \
    go build -trimpath -ldflags="-s -w" -o /out/server ./cmd/server

# ==========================================
# Stage 2: Minimal distroless runtime (~15-20 MB)
# ==========================================
FROM gcr.io/distroless/static-debian13:nonroot AS runner

WORKDIR /app

COPY --from=builder --chown=65532:65532 /out/server /app/server
COPY --from=builder --chown=65532:65532 /src/etc /app/etc

ENV CONFIG_PATH=/app/etc \
    PORT=8080
EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD ["/app/server", "-healthcheck"]

USER 65532:65532
ENTRYPOINT ["/app/server"]
