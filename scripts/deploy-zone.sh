#!/bin/sh
set -eu

ROOT_DIR="$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)"

echo "Deploying A mis kinos on? from $ROOT_DIR"

cd "$ROOT_DIR"

if command -v git >/dev/null 2>&1; then
  echo "Updating repository..."
  git pull --ff-only
fi

echo "Installing backend dependencies..."
cd "$ROOT_DIR/backend"
if [ -f package-lock.json ]; then
  npm ci
else
  npm install
fi

echo "Installing frontend dependencies..."
cd "$ROOT_DIR/frontend"
if [ -f package-lock.json ]; then
  npm ci
else
  npm install
fi

cd "$ROOT_DIR"
sh scripts/build-production.sh

if command -v pm2 >/dev/null 2>&1; then
  echo "Reloading PM2 app..."
  pm2 reload "$ROOT_DIR/pm2.json" --update-env || pm2 start "$ROOT_DIR/pm2.json"
else
  echo "PM2 command not found. Reload the app from Zone control panel."
fi

echo "Deployment complete."
