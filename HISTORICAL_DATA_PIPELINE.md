# Historical match data ingestion and evaluation

This pipeline accepts historical full-time results as CSV or JSON records. It is an ingestion/cleaning foundation, not a trained prediction model and not evidence of predictive accuracy.

## Supported input columns

Required: `date` (ISO YYYY-MM-DD), `league`, `home`, `away`, `home_score`, `away_score`. Optional: `season`, `status`. Common football-data aliases are accepted, including FTHG/FTAG and HG/AG. Only completed matches with valid non-negative integer full-time scores are retained.

## Use

```js
import { readFile } from "node:fs/promises";
import { parseHistoricalCsv, cleanHistoricalMatches, groupByLeague, chronologicalSplit } from "./historical-data.js";

const raw = parseHistoricalCsv(await readFile("historical-results.csv", "utf8"));
const cleaned = cleanHistoricalMatches(raw);
console.log(cleaned.summary, cleaned.rejected);
for (const league of groupByLeague(cleaned.matches)) {
  const rows = cleaned.matches.filter(m => m.league === league.league);
  const split = chronologicalSplit(rows);
  // Train/tune only on train/validation; report final metrics on untouched test.
}
```

## Integrity and evaluation rules

- Never fill missing scores with zero or infer a final result from an in-play score.
- Exact duplicate fixtures are rejected; duplicate fixture keys with conflicting scores are flagged and excluded.
- Keep competitions separate for league-by-league analysis.
- Split chronologically, never randomly, to prevent future-result leakage.
- Fit all model parameters and thresholds using training data; tune only on validation data; evaluate once on the untouched test period.
- Report sample size, date range, league/season, missing/rejected rows, Brier score/log loss for probabilities, calibration by probability bucket, and baseline comparisons. For Over 2.5, also report precision, recall, accuracy, and prevalence.
- Do not publish model-confidence claims when the data source, coverage, or test sample is inadequate.

## Current limitation

No historical dataset is bundled and this module does not fetch provider archives or write to production storage. A real backtest remains blocked until a licensed/exported historical dataset is supplied and ingested. Provider API access for current fixtures/results is not proof of historical coverage.
