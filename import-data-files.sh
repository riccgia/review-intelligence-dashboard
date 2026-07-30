#!/usr/bin/env bash

set -euo pipefail

DOWNLOADS="/mnt/c/Users/ricca/Downloads"
PROJECT="$(pwd)"

if [[ ! -f "$PROJECT/index.html" ]]; then
  echo "Error: Run this script from the review-intelligence-dashboard root."
  exit 1
fi

mkdir -p data docs source-data

move_file() {
  local source_name="$1"
  local destination="$2"
  local source="$DOWNLOADS/$source_name"

  if [[ -f "$source" ]]; then
    mv "$source" "$PROJECT/$destination"
    echo "Moved: $source_name -> $destination"
  elif [[ -f "$PROJECT/$destination" ]]; then
    echo "Already present: $destination"
  else
    echo "Missing: $source_name"
  fi
}

echo "Importing dashboard data files..."
echo

move_file "client.json"                 "data/client.json"
move_file "analysis.json"               "data/analysis.json"
move_file "reviews.enriched.json"       "data/reviews.enriched.json"
move_file "taxonomy.json"               "data/taxonomy.json"

move_file "DATA_MODEL.md"               "docs/DATA_MODEL.md"
move_file "CLASSIFICATION_METHOD.md"    "docs/CLASSIFICATION_METHOD.md"

move_file "reviews.normalized.json"     "source-data/reviews.normalized.json"

move_file \
  "dataset_Google-Maps-Reviews-Scraper_2026-07-30_07-55-31-120.json" \
  "source-data/raw-apify-export.json"

move_file \
  "dataset_Google-Maps-Reviews-Scraper_2026-07-30_07-55-31-120.csv" \
  "source-data/raw-apify-export.csv"

echo
echo "Current project files:"
find data docs source-data -maxdepth 1 -type f -printf '%p\n' | sort

echo
echo "Import complete."
