# Walking verification and evidence

BeyondSteps verifies genuine walking distance and arrival at the selected restaurant. It does not require one prescribed path. Alternative routes, loops, detours, direction changes, and breaks are valid parts of a walk.

Quota unlock and restaurant arrival are separate milestones: reaching the walking target saves the coupon and sends an unlock notification. The redeemable code remains locked until the customer reaches the restaurant and confirms arrival before the coupon deadline.

## Evidence flow

```text
Browser GPS samples
        ↓
Backend validates time, accuracy, coordinates, and plausible displacement
        ↓
Noise filtering and long-gap exclusion
        ↓
Raw, filtered, and verified distance plus movement metrics
        ↓
Confidence score and independent reward eligibility gates
        ↓
Quota unlock notification → restaurant arrival check → score and feedback
        ↓
Admin Past Routes verification report
```

The client sends GPS samples. The backend validates timestamps, accuracy, coordinates, and displacement, calculates distances and score, and controls quota unlock, arrival, and reward issuance. The client cannot submit a distance or confidence score. A fresh destination geofence check is required when the customer taps **Reached**. Live reward token creation and redemption use conditional atomic writes. Prototype demo journeys can simulate the full process, collect route feedback, and redeem coupons; the coupon is clearly labeled **DEMO COUPON**. Live route history is available only to Cognito users in the `beyondsteps-admins` group.

## Distance accounting

- **Raw GPS distance** is the sum of plausible GPS segment displacement before noise filtering. It is diagnostic and never directly satisfies the coupon target.
- **Filtered distance** is plausible displacement after subtracting an accuracy-aware noise allowance.
- **Verified walking distance** is filtered displacement from intervals within the configured walking-speed envelope. This alone drives target progress and live reward eligibility.
- Duplicate or out-of-order timestamps, invalid accuracy, implausible coordinate displacement, and fixes outside the journey time bounds are discarded.
- A segment crossing a significant sampling gap receives no credit. The gap contributes to continuity metrics; missing displacement is never estimated.
- Repeated stationary points and small accuracy-scale jitter do not add walking distance.

The filter derives a noise allowance from both fixes' reported uncertainty, bounded to 4–30 metres. Plausibility allows displacement up to 5 m/s plus twice the combined uncertainty. Segments averaging above 8 km/h receive no walking credit. Sustained speed above 12 km/h across several consecutive intervals is flagged; an isolated spike alone does not disqualify a walk.

## Route freedom and route versions

Navigation can recalculate against the user's position and remaining target. Each planned route version is recorded with its activation time, and accepted GPS samples carry the version active when recorded. Route comparisons are diagnostic only; route adherence is excluded from confidence weights and eligibility. The UI may show route geometry and turn cues as navigation guidance.

## Confidence model

Initial weights and thresholds live in backend `verificationConfig`:

| Signal | Weight | What it reflects |
| --- | ---: | --- |
| Speed consistency | 30% | Average moving speed relative to a comfortable walking range. |
| GPS accuracy and quality | 25% | Reported accuracy and reliability of accepted samples. |
| Tracking continuity | 20% | Sampling gaps and temporal coverage. |
| Movement plausibility | 15% | High-speed intervals and GPS movement patterns. |
| Distance and duration consistency | 10% | Verified distance relative to the target. |

Classifications are experimental: **80–100 Verified**, **60–79 Needs additional verification**, and **below 60 Not verified**. Weights, score thresholds, minimum sample count, and minimum reliable coverage are configurable starting values for calibration against reviewed sessions.

## Mandatory reward conditions

Confidence alone cannot issue a live reward. The backend independently requires:

1. Verified walking distance meets the coupon target.
2. At least four accepted GPS samples and 25% reliable tracking coverage.
3. A final reliable fix inside the accuracy-aware restaurant radius (35 metres base, widened by GPS accuracy and capped at 150 metres).
4. No sustained sequence of vehicle-speed intervals.
5. A completed backend verification before a live redemption code can be issued.

After quota unlock, the customer can keep walking or use another mode of travel to reach the restaurant before the coupon deadline. Arrival generates the final score breakdown and asks for route feedback. Prototype demo workspaces allow a simulated walk to proceed through arrival, feedback, and redemption; these coupons are visibly labeled **DEMO COUPON**. Optional step-count and motion sensors are not integrated, and their absence does not lower the GPS-only score.

## Reported movement metrics

Admin → **Past Routes** exposes the persisted verification details for each completed walk:

- Raw GPS, filtered, and verified walking distance, plus target distance remaining at completion.
- Session duration, moving time, average session speed, average moving speed, median interval speed, maximum raw speed, maximum sustained speed, and 95th-percentile speed.
- Received, accepted, discarded, accurate, and implausible GPS fix counts; mean reported accuracy; GPS quality score; and a speed sample plot.
- Longest sampling gap, covered time, reliable coverage percentage, stationary drift, high-speed fixes, and sustained vehicle-speed intervals.
- Confidence score and weighted components, classification, destination distance and geofence radius, proximity, movement plausibility, distance consistency, findings, and eligibility outcome.
- Route versions and route adherence as optional diagnostics, with each GPS sample tied to the route version active at capture. Route adherence never affects the score.

The report is served by `/roads/past-routes` and returns the latest 100 completed sessions. GPS tracks and findings are persisted with the journey in DynamoDB. The AWS SAM template provisions the table and Cognito administrator group; the API handler checks the group claim before returning live GPS trails. Demo history stays within its selected demo workspace. Older records may not contain fields introduced by newer verification versions.

## Current limits and calibration

Urban canyons, indoor locations, device settings, and operating-system suspension can reduce GPS accuracy or coverage. GPS alone cannot prove a person's exact mode of movement. Thresholds are starting safeguards, not calibrated fraud detection; tune them against consented, reviewed sessions. Step counts and motion sensors are not currently part of the scorer.

## Automated coverage

Automated tests exercise varied walking pace, alternative routes, repeated route geometry, incomplete distance, destination arrival, low coverage, sustained vehicle-speed sequences, isolated spikes, invalid and duplicate fixes, tracking gaps, stationary drift, route-version/sample linkage, demo coupon redemption, and administrator metric serialization and access controls. Device-level GPS and sensor behavior still needs acceptance testing on supported phones.
