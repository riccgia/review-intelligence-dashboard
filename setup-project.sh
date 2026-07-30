#!/usr/bin/env bash

set -euo pipefail

echo "Creating project folders..."

mkdir -p \
  css \
  js \
  data \
  docs \
  source-data

echo "Creating missing project files..."

touch \
  index.html \
  css/styles.css \
  js/app.js \
  README.md \
  .gitignore

cat > .gitignore <<'GITIGNORE'
# Private and intermediate data
source-data/

# Local files
.DS_Store
Thumbs.db

# Editor settings
.vscode/

# Logs
*.log
GITIGNORE

echo
echo "Project structure created:"
find . -maxdepth 2 \( -type f -o -type d \) | sort

echo
echo "Done."
