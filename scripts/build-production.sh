#!/bin/sh
set -eu

ROOT_DIR="$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)"

echo "Building frontend..."
cd "$ROOT_DIR/frontend"
npm run build

echo "Building backend..."
cd "$ROOT_DIR/backend"
npm run build

echo "Production build complete."
