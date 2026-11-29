FROM rust:1-slim-bookworm AS builder
WORKDIR /app

# Pre-compile third-party crates in a cacheable Docker layer before copying app sources.
# Use `cargo clean --release -p relay-backend` so Cargo removes only the dummy binary and
# its fingerprints (guaranteeing the real src/ tree always compiles in the next layer)
# while keeping all compiled third-party dependencies cached.
COPY Cargo.toml ./
RUN mkdir -p src && printf 'fn main() {}\n' > src/main.rs \
  && cargo build --release \
  && cargo clean --release -p relay-backend \
  && rm -rf src

# Build the real relay-backend release binary against cached crate dependencies.
COPY src ./src
RUN cargo build --release

FROM debian:bookworm-slim
RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates \
  && rm -rf /var/lib/apt/lists/* \
  && useradd --system --no-create-home --shell /usr/sbin/nologin relay
COPY --from=builder /app/target/release/relay-backend /usr/local/bin/relay-backend
USER relay
EXPOSE 8080
CMD ["relay-backend"]
