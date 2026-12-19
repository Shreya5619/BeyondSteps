# Walking verification and evidence

BeyondSteps evaluates whether a customer completed a genuine walking journey and arrived at the selected restaurant. The system does not require a person to follow one planned path. Alternative routes, loops, detours, direction changes, and stops are valid parts of a walk.

## Evidence flow

```text
Browser GPS samples
        ↓
Backend validates time, accuracy, coordinates, and plausible displacement
        ↓
Noise filtering + long-gap exclusion
        ↓
Raw / filtered / verified distance and movement metrics
        ↓
Confidence score + independent reward eligibility gates
        ↓
Atomic transition to redeemable coupon only when verified
        ↓
Analytics availbale for verification in the admin dashboard
```

The client sends GPS samples; the backend timestamps acceptance, validates them, calculates distances and score, and issues the reward state. The client cannot submit a distance or confidence score. Reward creation is an idempotent state transition on the journey record, and coupon redemption uses a separate atomic claim.

## Distance accounting

- **Raw distance** is the sum of plausible GPS segment displacement before noise filtering. It is diagnostic and never directly satisfies the coupon target.
- **Filtered distance** is plausible displacement after subtracting an accuracy-aware noise allowance.
- **Verified walking distance** is filtered displacement from intervals that fall within the configured walking-speed envelope. This is the only distance used for target progress and reward eligibility.
- GPS points with duplicate/out-of-order timestamps, invalid accuracy, implausible coordinate displacement, or invalid time bounds are discarded.
- A segment crossing a significant sampling gap is not credited. The gap is recorded in continuity metrics; missing displacement is never estimated across that interval.
- Repeated stationary points and small accuracy-scale jitter do not add walking distance.

The current filter uses a noise allowance derived from the uncertainty of both fixes, bounded to 4–30 metres. Plausibility allows displacement up to 5 m/s plus twice the combined reported GPS uncertainty. Segments with average speed above 8 km/h do not add walking credit. Sustained speed above 12 km/h across several consecutive intervals is a mandatory review failure; isolated spikes reduce movement confidence but do not by themselves disqualify a walk.

## Route freedom and route versions

Navigation can recalculate against the user's position and remaining target. Each planned route version is recorded with its activation time, and accepted GPS samples carry the version current at recording. Route comparisons are diagnostic only; route adherence is excluded from the confidence weights and cannot reduce eligibility. The current UI may show route geometry and turn cues to help navigation.

## Confidence model

The backend keeps the initial weights and classification thresholds in `verificationConfig`:

| Signal | Weight | What it reflects |
| --- | ---: | --- |
| Speed consistency | 30% | Plausibility of average moving speed against a comfortable walking range. |
| GPS accuracy and quality | 25% | Reported accuracy and reliability of accepted samples. |
| Tracking continuity | 20% | Sampling gaps and temporal coverage of the session. |
| Movement plausibility | 15% | Unsupported high-speed intervals and GPS movement patterns. |
| Distance and duration consistency | 10% | Verified distance relative to the target. |

Classifications are experimental: **80–100 Verified**, **60–79 Needs additional verification**, and **below 60 Not verified**. Weights and thresholds are configuration constants, ready for future calibration from reviewed sessions.

## Mandatory reward conditions

Confidence is never sufficient by itself. Reward issuance separately requires:

1. Verified walking distance meets the coupon target.
2. At least four accepted GPS samples and at least 25% reliable tracking coverage.
3. A final reliable fix inside an accuracy-aware destination radius (35 metres base, widened by GPS accuracy and capped at 150 metres).
4. No sustained pattern of consecutive vehicle-speed intervals.
5. For live accounts, a recorded GPS session that passes the walking verification checks. Prototype demo workspaces may simulate arrival, provide route feedback, and redeem coupons so the complete product flow can be explored; coupon previews and completed coupons display a **DEMO COUPON** label for simulated journeys.

Only a `Verified` live session satisfying those conditions moves into the redeemable state. Lower confidence or failed conditions preserve the session assessment, leave the live reward locked, and provide findings so the person can continue walking or retry where appropriate. Prototype demo workspaces intentionally let a simulated arrival proceed through route feedback and coupon redemption; the merchant flow marks these as **DEMO COUPON** so they are distinguishable from live verified walks. Missing optional step-count or motion sensors do not lower the score; those sensors are not currently integrated.

## Reported movement metrics

The saved walk session includes average moving speed, median and 95th-percentile interval speeds, maximum raw speed, maximum sustained-speed summary, accepted/discarded samples, GPS accuracy totals, largest sampling gap, and coverage. The customer and Road Intelligence reports expose verified distance, GPS quality, movement consistency, destination status, score components, and readable findings. All these can be seen on the admin dashboard

## Current limits and calibration

GPS evidence is imperfect: urban canyons, indoor locations, device settings, and operating-system suspension can reduce accuracy or coverage. The system avoids crediting unsupported travel across gaps, but GPS alone cannot prove a person’s exact mode of movement. Thresholds are starting safeguards and should be tuned against consented, reviewed sessions before being treated as calibrated fraud detection. Step counts, motion sensors, merchant-assisted arrival, and human-review tooling are not currently part of the scorer. Admin dahsboard present the metrics but processing system for this has yet to be implmented

## Automated coverage

Tests cover score bands and the independent gates for varied walking pace, route independence, incomplete distance, destination arrival, low coverage, sustained vehicle-speed patterns, isolated spikes, invalid/duplicate fixes, breaks, stationary drift, and route-version/sample linkage. Existing engine tests cover reward issuance state, idempotent coupon claims, and redemption. Demo simulation deliberately supports coupon redemption for prototype exploration and is tested separately from live eligibility. Device-level GPS and sensor behavior still needs acceptance testing on supported phones.

