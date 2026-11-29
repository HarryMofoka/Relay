FROM rust:1-slim-bookworm AS builder
WORKDIR /app

# Pre-compile third-party crates in a cacheable Docker layer before copying app sources.
# Clear relay-backend fingerprints afterwards so Buildah's deterministic SOURCE_DATE_EPOCH
# never causes Cargo to skip compiling the real src/ tree.
COPY Cargo.toml ./
RUN mkdir -p src && printf 'fn main() {}\n' > src/main.rs \
  && cargo build --release \
  && rm -rf src target/release/relay-backend target/release/deps/relay_backend* target/release/.fingerprint/relay-backend*

# Build the real relay-backend release binary against cached crate dependencies.
COPY src ./src
RUN cargo build --release

FROM debian:bookworm-slim
RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates \
  && rm -rf /var/lib/apt/lists/* \
  && useradd --system --uid 10001 --no-create-home --shell /usr/sbin/nologin relay
COPY --from=builder /app/target/release/relay-backend /usr/local/bin/relay-backend
USER relay
EXPOSE 8080
CMD ["relay-backend"]
