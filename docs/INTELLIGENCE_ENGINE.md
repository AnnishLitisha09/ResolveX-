# ResolveX Explainable Rule-Based Intelligence Engine

All scoring and recommendation modules in ResolveX are **deterministic, explainable rule-based algorithms**. They do **not** call external AI APIs or use machine learning models.

---

## 1. Duplicate Incident Detection (`server/src/services/intelligence/duplicateDetection.service.js`)

When evaluating an incident (or draft report) against existing non-rejected incidents (excluding itself and dismissed suggestions):

$$
D = (0.40 \times \text{textSimilarity}) + (0.30 \times \text{geoSimilarity}) + (0.20 \times \text{categoryMatch}) + (0.10 \times \text{timeProximity})
$$

- **Text similarity (0–1):** Generic + domain stop-word-filtered unigram and bigram Jaccard similarity $|A \cap B| / |A \cup B|$ over `title + description`.
- **Geographic similarity (0–1):** Haversine great-circle distance $d$ normalized over per-category radius (`Public Safety: 300 m`, `Water Leakage: 500 m`, `Streetlight Failure: 200 m`, `Road Damage: 500 m`, `Drainage Problem: 500 m`, `Garbage / Waste: 400 m`, `Other: 1000 m`), preceded by a MongoDB geospatial bounding-box pre-filter. Missing coordinates receive a neutral `0.5` score.
- **Category match (0–1):** Graded similarity matrix (`1.0` for identical categories, `0.7` between `Water Leakage` and `Drainage Problem`, `0.4` between `Streetlight Failure` and `Public Safety`, `0.3` between `Drainage Problem` and `Road Damage`, etc.).
- **Time proximity (0–1):** Linear decay over per-category time windows (`Public Safety: 24 h`, `Water Leakage: 72 h`, `Garbage / Waste: 72 h`, `Drainage Problem: 96 h`, `Road Damage / Streetlight Failure / Other: 168 h`).
- **Threshold & candidate filtering:** Configurable via `DUPLICATE_DETECTION_CONFIG.similarityThreshold` (default `0.65`), automatically excluding self, rejected incidents, dismissed suggestions, and same-citizen duplicates.
- **Safety rules:** Never compares an incident with itself, never auto-merges, preserves original `Report` documents, and requires explicit confirmation (`POST /api/intelligence/duplicates/:incidentId/confirm-link`).

---

## 2. Explainable Priority Scoring (`server/src/services/intelligence/priorityScoring.service.js`)

$$
P = (0.35 \times \text{severity}) + (0.25 \times \text{affectedPopulation}) + (0.20 \times \text{urgency}) + (0.10 \times \text{age}) + (0.10 \times \text{communitySupport})
$$

Each factor is normalized to **0–100**:
- **Severity (35%):** Category baseline (`Public Safety: 88`, `Water Leakage: 72`, `Drainage Problem: 68`, `Road Damage: 62`, `Streetlight Failure: 50`, `Garbage / Waste: 45`, `Other: 35`) + `impactLevel` modifier (`LOW: -15`, `MODERATE: 0`, `HIGH: +12`, `SEVERE: +20`), clamped `0–100`.
- **Affected Population (25%):** Piecewise scale from estimated affected residents (`0`: 10, `1–10`: 20, `11–50`: 45, `51–200`: 70, `201–500`: 85, `>500`: 100).
- **Urgency (20%):** Based on `reportedRisk` (`LOW: 25`, `MODERATE: 50`, `HIGH: 75`, `IMMEDIATE: 95`).
- **Age (10%):** Linear ramp up to 72 hours open (`0` once `RESOLVED`, `CLOSED`, or `REJECTED`).
- **Community Support (10%):** Scales with linked `reportCount` ($\min(100, \text{reportCount} \times 20)$).

### Priority Thresholds
- `80–100`: `CRITICAL`
- `60–79`: `HIGH`
- `35–59`: `MEDIUM`
- `0–34`: `LOW`

---

## 3. Worker Assignment Recommendation (`server/src/services/intelligence/assignmentRecommendation.service.js`)

Excludes inactive (`isActive: false`) and unavailable (`isAvailable: false`) field workers, then ranks eligible workers using:

$$
S = (0.40 \times \text{skillsMatch}) + (0.30 \times \text{workloadSuitability}) + (0.20 \times \text{distanceScore}) + (0.10 \times \text{availability})
$$

- **Skills Match (40%):** Matches worker `skills` against category skill keywords and incident text tokens.
- **Workload Suitability (30%):** Counts open assigned incidents (`ASSIGNED` / `IN_PROGRESS`) against `maxOpenWorkload = 5` (`0` open = `100`, `5+` = `0`).
- **Distance (20%):** Haversine distance from worker `baseLocation` to incident `location` over 20 km (`50` neutral fallback if worker coordinates are unset).
- **Availability (10%):** `100` for active, available workers.
- **Confirmation:** Never auto-assigns; admins confirm assignment manually via `PATCH /api/incidents/:id/assign`.
