# Review Classification Method

## Purpose

This project separates source records, review-level classifications, and aggregated dashboard findings.

- `reviews.normalized.json`: source-neutral review records
- `taxonomy.json`: reusable classification vocabulary
- `reviews.enriched.json`: normalized reviews plus review-level classifications
- `analysis.json`: aggregated metrics, trends, evidence, incident clusters, and action priorities

## Coverage

- Total reviews: 1100
- Written reviews classified semantically: 654
- Star-only reviews retained for rating analysis: 446
- Semantic coverage: 59.5%

## Classification logic

The classifier is deterministic and auditable. It uses:

1. Normalized written text and translated text where supplied by the scraper.
2. A controlled multi-label taxonomy.
3. Keyword and phrase matches for theme detection.
4. Sentence-level evidence selection.
5. A sentiment lexicon combined with the review rating as a prior.
6. Structured review context for trip type, travel group, and experience-type inference.
7. Flags for critical, unanswered, operational-risk, low-confidence, and rating-text mismatch cases.
8. Possible incident clustering for nearby low-rated reviews sharing multiple themes.

## Interpretation

Theme counts refer only to reviews containing written text. Overall rating distributions use every review.

A classification is an analytical aid, not ground truth. Before publishing precise external claims, manually validate a stratified sample and correct the taxonomy or rules where necessary.

## Recommended next validation

Review at least 100 records:

- 20 one-star
- 15 two-star
- 15 three-star
- 20 four-star
- 20 five-star
- 10 translated or mixed-sentiment reviews

Record corrections in a validation file and use them to improve version 1.1 of the classifier.
