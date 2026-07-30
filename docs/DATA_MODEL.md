# Review Intelligence Data Model

## Recommendation

Use a two-file runtime model:

- `client.json`: client identity, source metadata, branding and dashboard settings.
- `reviews.normalized.json`: one consistent review array, independent of scraper or platform.

Keep raw scraper exports outside the public website. Normalize them during a build step.

## Dataset assessment

- Records: 1100
- Sources: Google 1076; Tripadvisor 24
- Date range: 2018-01-02 to 2026-07-27
- Normalized mean rating: 4.18
- Reviews with text: 654 (59.5%)
- Owner responses: 141 (12.8%)
- Reviews with images: 218 (19.8%)
- Duplicate review IDs: 0

## Core review contract

```json
{
  "id": "stable source review ID",
  "source": "Google",
  "sourceUrl": "https://...",
  "publishedAt": "ISO-8601 timestamp",
  "rating": 4,
  "text": "translated text when available, otherwise original",
  "originalText": null,
  "originalLanguage": "en",
  "translatedLanguage": null,
  "likes": 0,
  "ownerResponse": {
    "text": "...",
    "publishedAt": "ISO-8601 timestamp"
  },
  "context": {},
  "subratings": {},
  "mediaCount": 0,
  "reviewer": {
    "displayName": "optional",
    "isLocalGuide": false,
    "reviewCount": 3
  }
}
```

## Data-quality rules

1. Convert platform-specific ratings such as `"1/5"` into numeric `rating`.
2. Prefer translated text for analysis; retain original text separately.
3. Preserve textless star ratings for rating distributions, but exclude them from topic analysis.
4. Deduplicate by `source + id`.
5. Treat profile-level fields repeated on every record as metadata, not review fields.
6. Strip reviewer IDs, profile URLs and photo URLs from public assets.
7. Record analysis coverage. Topic findings should state the number of text-bearing reviews analysed.
8. Flag rating/text contradictions for review rather than silently correcting them.
9. Keep all automated themes as derived data, with method and confidence.
10. Separate source-level ratings. Do not imply that the Google score includes Tripadvisor reviews.

## Suggested derived-data module

Generate `analysis.json` during preprocessing:

```json
{
  "generatedAt": "...",
  "coverage": {
    "reviews": 1100,
    "textReviews": 654,
    "dateRange": {"from": "...", "to": "..."}
  },
  "kpis": {
    "averageRating": 4.18,
    "responseRate": 0.128,
    "positiveShare": 0.801,
    "negativeShare": 0.137
  },
  "ratingDistribution": [],
  "monthlyTrend": [],
  "segments": [],
  "themes": [],
  "alerts": [],
  "representativeReviews": []
}
```

## Dashboard information architecture

1. **Executive readout**: rating, volume, recency, response rate and one-sentence diagnosis.
2. **Trend and distribution**: monthly rating/volume plus 1–5 star mix.
3. **Experience drivers**: strengths and friction points, each with frequency, rating impact and evidence.
4. **Segment view**: family, friends, couples, source and language.
5. **Operational alerts**: emerging clusters, unresolved low ratings and abrupt theme changes.
6. **Response management**: response rate, latency where measurable, and unanswered critical reviews.
7. **Review explorer**: search, filters, source links and representative excerpts.
8. **Action board**: issue, evidence, recommended owner, priority and verification metric.

## Important implementation choice

The website should load only normalized and derived files. It should not perform NLP or theme extraction in the browser. That keeps the static site fast, reproducible and reusable.
