# beyondsteps architecture

The `web-platform` project contains the React and TypeScript PWA and its serverless AWS backend. The PWA runs on Amplify Hosting; the customer and merchant applications share an API and transaction engine implemented by API Gateway and AWS Lambda, with DynamoDB for operational data. Locally, Vite serves the API against a file-backed repository. On AWS, API Gateway verifies Cognito access tokens before invoking Lambda. The Lambda uses a DynamoDB table with composite keys and optimistic version checks. The SAM template is JSON-formatted YAML.

```mermaid
flowchart LR
    Browser --> Amplify
    Browser --> Cognito
    Browser --> Gateway[API Gateway HTTP API]
    Gateway --> Lambda
    Lambda --> DynamoDB
    Lambda --> Routes[Amazon Location Routes]
    Lambda --> Weather[Open-Meteo and CAMS]
    Schedule[EventBridge] --> Lambda
    Lambda --> CloudWatch
    Lambda --> Push[Browser push services]
    Push --> Worker[Browser service worker]
```

## State and inventory

An offer starts with an inventory allocation. A reservation transaction checks the offer version, decreases remaining stock, writes the journey, inserts one visitor–offer lock, registers a deadline, and records the request ID and lookup references. A server-controlled clock governs every expiry check. The worker sweeps due reservations every five minutes. Cancellation and unused reward expiry restore one unit. Redemption consumes its unit permanently. A competing write retries against fresh versions.

A journey holds a snapshot of its terms. GPS uses timestamped foreground fixes, reported accuracy, Haversine distance and a destination radius. A low-confidence arrival can switch to pickup. A pickup becomes a fulfilled visit only when venue staff confirm collection. GPS estimates cannot establish how someone travelled.

Each coupon belongs to a single journey. The server stores a SHA-256 digest of a rotating 96-bit random code with a two-minute lifetime. A confirm transaction updates the journey, inserts a unique redemption and releases its lock. Clients receive the code only on issue. Token lookup entries have DynamoDB TTL. Expiry checks run even when TTL cleanup is delayed.

## Identity and privacy

Cognito authorization-code flow uses PKCE and a public client. Session storage is managed by oidc-client-ts. Only the API Gateway JWT actor may act on a live journey. Each merchant operation checks an administrator-assigned venue membership. The demo uses a random workspace capability shared by the two demo roles. Treat its counter link as private. Demo requests cannot select the live partition.

The journey stores the latest GPS fix plus up to 96 hashed grid identifiers and first-visit distances for readings accurate to 35 m. Grid identifiers are approximate location data and may be reversible by enumeration. Completion clears the fix. Cancellation, expiry, profile erasure or feedback submission clear the grid history. Skipping leaves it available for later review. Profile erasure resets distance but does not retract submitted ratings.

After merchant confirmation, a single review and area updates commit together. Each area stores a weighted score sum and count with a 60-day half-life and three neutral prior votes. Whole-walk reports have quarter weight across multiple areas. Candidate ranking samples geometry every 20 m, balances length-weighted quality and the worst local score against extra distance and turns, and excludes short candidates whenever a qualifying route exists. No qualifying candidate yields an explicit shortfall. The demo workspace is isolated from live reports.

## External services

EventBridge invokes the service Lambda on coupon-check, engagement and campaign schedules. Notifications are delivered directly to authenticated users' browser subscriptions using Web Push and VAPID. Delivery leases prevent concurrent sends and success is recorded after acceptance; failed sends remain retryable. Journey changes also send percentage updates using a stable replacement tag. The provisioned SNS topic is not used for browser delivery. See [browser push setup and platform limits](browser-push.md). Campaign records use the `live#campaigns` partition with `title` and `message` fields.

MapLibre uses the Amazon Location `Standard` style and needs internet access. For local development, copy `.env.example` to `.env` and use the same region as the map key's allowed map resource; the example uses `us-east-1`. The key's allowed referrers must include `http://localhost:5173/*` or `http://127.0.0.1:5173/*`; the infrastructure template includes both local origins and the hosted origin. Browser GPS works on `localhost` and `127.0.0.1` after location permission is granted; plain-HTTP LAN hosts are not secure contexts. A demo route is simulated by default. To use Amazon Location pedestrian routes locally, configure `AWS_PROFILE` with `geo-routes:CalculateRoutes` permission in `AWS_REGION` and set `USE_AWS_ROUTES=true`. Route previews show a labelled straight-line estimate if the provider fails, with the failure logged by the local API. Current weather and US AQI come from Open-Meteo and CAMS for a selected neighbourhood. The live adapter caches responses for 15 minutes and includes timestamps and stale or unavailable states. The free Open-Meteo service is used for this noncommercial purpose. [Open-Meteo terms](https://open-meteo.com/en/terms)

Front-end photos are original AI-generated illustrations of fictional venues and food, saved under apps/web/public/art. Plus Jakarta Sans and Inter are bundled from Fontsource under the SIL Open Font License. Lucide supplies the interface icons. AWS SDK v3, oidc-client-ts, MapLibre, qrcode and ZXing handle service access, sign-in, mapping, coupon generation and camera decoding. npm records exact dependency versions in package-lock.json.

