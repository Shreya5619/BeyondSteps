# Road Intelligence field trial

Open Roads in customer navigation or compare routes from a walking journey. Use a demo room for rehearsal. All demo visitors in one room share one contributor identity. Never count these as independent testers.

## Rehearsal

Run `npm run test:e2e -- roads.spec.ts` from `web-platform` with simulated routes. The test creates an isolated demo room, saves a baseline, records a simulated fix and redemption, submits feedback through the form and verifies a different path wins. Screenshots go to .artifacts/road-demo. Keep the simulation label on them.

## Field protocol

1. With consent, select 5–10 public sections on alternative paths to one venue. Avoid home addresses. Record the start coordinates, destination, minimum distance and section IDs. Use the live service with separate signed-in walkers and Amazon Location routes.
2. Save the baseline in the comparison tab and export the JSON. Keep this tab open. Record the provider, candidates, distances, scores, coverage, confidence and selected path.
3. Have walkers record actual walks and redeem their coupons. Ask for honest feedback on specific observed sections. Include lighting, traffic comfort, surface, potholes and footpaths. Avoid identifiable people or number plates in photos.
4. Use Rerun baseline trip. Export again. Compare geometry hashes before attributing changes to feedback. Check for other concurrent reports, changes in instructions and time decay. Preserve unchanged outcomes too.
5. Save five views covering submission, coloured sections, timestamped history, route comparison and community statistics. Keep raw evidence private. Exports contain route coordinates. Redact location and time before public sharing where appropriate.
6. Ask separate walkers to evaluate comfort on each route without seeing the predicted scores. Record outcomes and extra distance. A changed recommendation alone does not establish an improvement in real-world conditions.

## How to present the result

Point to a reported section, its ratings and the confidence earned from distinct accounts. Show the same trip before and after. Explain the added walking distance, if any, and what the rank score rewarded. Distinguish a simulated decision change from independent field validation.

## Interpretation

GPS samples must pass journey time, accuracy and movement checks. Only recorded areas with accuracy at most 35 m can influence scoring. This checks proximity during the walk. It cannot certify the report or prove that accounts belong to distinct people. Sections are portions of candidate lines sampled about every 20 m and grouped by the existing approximate 90 m grid. A parallel street may inherit the same rating. Unrated sections are grey. Scores below 45 are red, 45–59 yellow and 60 or more green.

The historical score is recorded at submission. The current score decays towards 50 with a 60-day half-life on vote weight. A repeat account replaces its earlier vote in that area. Reports without a recorded area contribute only to overall statistics. Older records without contributor or segment metadata cannot be attributed retroactively.
