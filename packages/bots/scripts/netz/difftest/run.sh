#!/usr/bin/env bash
# B7 · Differentialtest der Netz-Kodierung TS ↔ Rust, parallel in Shards.
# Aufruf: packages/bots/scripts/netz/difftest/run.sh <partien> [shards]
# Braucht cargo, Node ≥ 23 und das Forschungsprojekt neben dem App-Repo (oder SCHAFKOPF_ML=/pfad).
# Baut in einem eigenen Zielordner; im Forschungsprojekt wird nichts verändert.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
app="$(cd "$here/../../../../.." && pwd)"
main_repo="$(dirname "$(git -C "$app" rev-parse --path-format=absolute --git-common-dir)")"
ml="${SCHAFKOPF_ML:-$(dirname "$main_repo")/Schafkopf_ML}"
N=${1:-100000}
SHARDS=${2:-16}
build="${NETZDIFF_BUILD:-${TMPDIR:-/tmp}/schafkopf-netzdiff}"
mkdir -p "$build/src"
cp "$here/src/main.rs" "$build/src/main.rs"
cat > "$build/Cargo.toml" <<TOML
[package]
name = "netzdiff"
version = "0.1.0"
edition = "2024"
publish = false

[dependencies]
skcore = { path = "$ml/crates/skcore" }

[workspace]
TOML
cargo build -q --release --manifest-path "$build/Cargo.toml"
PER=$(( (N + SHARDS - 1) / SHARDS ))
echo "Partien: $((PER * SHARDS)) in $SHARDS Shards, skcore aus $ml" >&2
pids=()
for s in $(seq 0 $((SHARDS - 1))); do
  ( "$build/target/release/netzdiff" "$PER" "$((s + 1))" \
      | node --import "$here/hooks.mjs" "$here/check.ts" > "$build/r$s.json" ) &
  pids+=($!)
done
status=0
for p in "${pids[@]}"; do wait "$p" || status=1; done
node -e '
const fs = require("fs"); const tot = {};
for (let s = 0; s < +process.argv[2]; s++) {
  const r = JSON.parse(fs.readFileSync(process.argv[1] + "/r" + s + ".json", "utf8"));
  for (const [k, v] of Object.entries(r)) tot[k] = Array.isArray(v) ? v.map((x, i) => x + ((tot[k] || [])[i] || 0)) : (tot[k] || 0) + v;
}
console.log(JSON.stringify(tot));' "$build" "$SHARDS"
exit $status
