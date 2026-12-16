# Duplicate Incident Detection Service Review

## Overview

File: `server/src/services/intelligence/duplicateDetection.service.js`

Formula:
```
D = 0.40 × textSimilarity + 0.30 × geoSimilarity + 0.20 × categoryMatch + 0.10 × timeProximity
```

Config (`server/src/config/intelligenceConfig.js`):
- `similarityThreshold: 0.65`
- `maxDistanceMeters: 1000`
- `maxTimeHours: 168` (7 days)
- Weights: text 0.4, geo 0.3, category 0.2, time 0.1

---

## Strengths (Working Well)

| Area | Assessment |
|------|------------|
| Jaccard implementation | Correct token-based Jaccard with stop-word removal, proper intersection/union, 4-decimal precision |
| Haversine formula | Mathematically correct great-circle distance using spherical trigonometry |
| Normalization | All factors normalized to [0,1] with linear decay for geo/time |
| Edge case handling | Returns 0 for empty tokens, null for missing coordinates, self-comparison blocked |
| Deterministic & explainable | No ML black boxes; each factor visible in output |
| Safety rules | Never auto-merges, preserves original Report documents, requires explicit confirmation |
| Unit tests | Comprehensive tests for exact match, no-match, partial overlap, missing coords, time decay |

---

## Issues & False-Positive Risks

### 1. Stop-word list misses domain-specific terms (High risk)

Current stop words are generic English (`the`, `and`, `is`, etc.). Domain terms like `road`, `street`, `main`, `central`, `near`, `location`, `problem`, `report`, `issue` are **not** filtered, creating noise.

**Example:**
- "Pothole on Main Road" → tokens `{pothole, main, road}`
- "Pothole on Oak Road" → tokens `{pothole, oak, road}`
- Jaccard = 2/4 = **0.5** despite different roads

**Fix:** Add domain stop words:
```javascript
const DOMAIN_STOP_WORDS = new Set([
  'street', 'road', 'avenue', 'ave', 'lane', 'boulevard', 'blvd',
  'near', 'corner', 'intersection', 'block', 'area', 'location',
  'issue', 'problem', 'incident', 'report', 'complaint',
  'main', 'central', 'downtown', 'uptown', 'side',
]);
```

### 2. Tokenization loses multi-word entities (Medium risk)

"water pipe burst" → `{water, pipe, burst}` — loses "water pipe" as a concept. Two incidents about the same physical pipe may score low if wording varies slightly.

**Fix:** Add bigram support:
```javascript
function tokenizeWithBigrams(text) {
  const unigrams = tokenizeText(text);
  const words = [...unigrams];
  const bigrams = new Set();
  for (let i = 0; i < words.length - 1; i++) {
    bigrams.add(`${words[i]} ${words[i+1]}`);
  }
  return { unigrams, bigrams };
}
```

### 3. Category match is binary (0/1) (Medium risk)

"Water Leakage" vs "Drainage Problem" are related infrastructure issues but score **0**. Two incidents about the same flooding event could be missed.

**Fix:** Graded category similarity matrix:
```javascript
const CATEGORY_SIMILARITY = {
  'Water Leakage': { 'Drainage Problem': 0.7, 'Other': 0.1 },
  'Drainage Problem': { 'Water Leakage': 0.7, 'Road Damage': 0.3 },
  'Road Damage': { 'Drainage Problem': 0.3, 'Streetlight Failure': 0.1 },
  'Streetlight Failure': { 'Public Safety': 0.4 },
  // ...
};
```

### 4. 1000m geo threshold too generous in dense areas (Medium risk)

1000m in NYC covers multiple blocks with many distinct incidents. In rural areas, 1000m may be the same neighborhood. One-size-fits-all distance causes false positives in cities and false negatives in rural zones.

**Fix:** Per-category distance thresholds:
```javascript
const CATEGORY_CONFIG = {
  'Public Safety': { maxDistanceMeters: 300, maxTimeHours: 24 },
  'Water Leakage': { maxDistanceMeters: 500, maxTimeHours: 72 },
  'Streetlight Failure': { maxDistanceMeters: 200, maxTimeHours: 168 },
  'Road Damage': { maxDistanceMeters: 500, maxTimeHours: 168 },
};
```

### 5. Time window = 7 days regardless of category (Medium risk)

A "Streetlight Failure" reported 6 days apart is likely the same light. A "Public Safety" threat 6 days apart may be unrelated. Uniform 168-hour window lacks category awareness.

**Fix:** Same `CATEGORY_CONFIG` above should drive `maxTimeHours` too.

### 6. Performance: fetches ALL non-rejected incidents → O(n) in-memory scoring (High risk)

`findDuplicateSuggestionsForIncident` queries **every** non-rejected incident and scores each in JavaScript. With 10k+ incidents this is slow and memory-intensive. No geospatial pre-filter is applied.

**Fix:** MongoDB geospatial pre-filter before in-memory scoring:
```javascript
const bbox = getBoundingBox(lat, lng, config.maxDistanceMeters);
const candidates = await Incident.find({
  _id: { $ne: sourceId, $nin: dismissedIds },
  status: { $ne: INCIDENT_STATUSES.REJECTED },
  'location.latitude': { $gte: bbox.minLat, $lte: bbox.maxLat },
  'location.longitude': { $gte: bbox.minLng, $lte: bbox.maxLng },
}).sort({ createdAt: -1 });
```

Also add indexes:
```javascript
incidentSchema.index({ 'location.latitude': 1, 'location.longitude': 1 });
incidentSchema.index({ citizenId: 1, status: 1 });
incidentSchema.index({ category: 1, status: 1, createdAt: -1 });
```

### 7. Missing coordinates → geoSimilarity = 0 (Medium risk)

Incidents without coordinates get geo score 0, punishing them even when text/category/time strongly indicate a duplicate. Neutral (0.5) would be more appropriate.

**Fix:**
```javascript
const geoSimilarity = distanceMeters !== null
  ? calculateGeographicSimilarity(distanceMeters)
  : 0.5; // neutral instead of punitive
```

### 8. Same-citizen duplicates not filtered (Low risk)

Same user could submit 3 reports for the same issue; all get flagged as duplicates, creating noise.

**Fix:** Exclude same citizen in candidate query:
```javascript
candidateId: { $ne: sourceIncident.citizenId }
```

### 9. Static weights don't adapt when signals missing (Medium risk)

If geo is missing (score forced to 0), text's 40% weight doesn't increase to compensate. A strong text match (1.0) + missing geo + category match (1.0) + time match (1.0) scores only 0.70 — barely above threshold.

**Fix:** Dynamic weight redistribution when signals are unavailable:
```javascript
function adjustWeightsForMissingSignals(hasGeo, hasTime, weights) {
  const activeWeights = { ...weights };
  let missingWeight = 0;
  if (!hasGeo) { missingWeight += weights.geo; activeWeights.geo = 0; }
  if (!hasTime) { missingWeight += weights.time; activeWeights.time = 0; }
  const totalActive = Object.values(activeWeights).reduce((a,b) => a+b, 0);
  for (const k of Object.keys(activeWeights)) {
    if (activeWeights[k] > 0) {
      activeWeights[k] += missingWeight * (weights[k] / totalActive);
    }
  }
  return activeWeights;
}
```

### 10. Threshold calibration unvalidated (Medium risk)

`similarityThreshold: 0.65` has no data-backed calibration. Consider lowering to `0.60` since human confirmation already exists as a safety gate.

---

## Score Walkthroughs

| Scenario | Text | Geo | Category | Time | Total | Verdict |
|----------|------|-----|----------|------|-------|---------|
| Exact same text, 50m apart, same cat, 1hr apart | 1.0 | 1.0 | 1.0 | 1.0 | **1.00** | ✅ Match |
| Same text, 800m apart, same cat, 3 days apart | 1.0 | 0.2 | 1.0 | 0.82 | **0.746** | ✅ Match |
| Similar text (0.4), 200m apart, different cat, 1 day apart | 0.4 | 0.8 | 0.0 | 0.94 | **0.514** | ❌ Below 0.65 |
| Same text, coords missing, same cat, 1hr apart | 1.0 | 0.0 | 1.0 | 1.0 | **0.70** | ⚠️ Barely matches |

---

## Recommended Changes (Priority Order)

| Priority | Change | Effort | Impact |
|----------|--------|--------|--------|
| **P1** | Add MongoDB geospatial pre-filter + indexes | Low | High (performance) |
| **P2** | Handle missing coords as neutral (0.5) instead of 0 | Low | Medium (recall) |
| **P3** | Add domain stop words + bigram tokenization | Medium | High (precision) |
| **P4** | Category similarity matrix (graded instead of binary) | Medium | Medium (recall) |
| **P5** | Per-category geo/time thresholds | Medium | Medium (context) |
| **P6** | Dynamic weight redistribution for missing signals | Low | Medium (robustness) |
| **P7** | Same-citizen exclusion filter | Low | Low (noise reduction) |
| **P8** | Recalibrate threshold (0.65 → 0.60) | Low | Medium |

---

## Safety Preservation

All recommendations preserve:
- **No auto-merge**: duplicates require explicit admin/citizen confirmation
- **Report preservation**: original Report documents are never deleted
- **Explainable scoring**: every factor remains visible in output
- **Dismiss mechanism**: rejected suggestions stored in `dismissedDuplicates`

No existing implementation is replaced — these are additive or parameter adjustments to the current rule-based engine.