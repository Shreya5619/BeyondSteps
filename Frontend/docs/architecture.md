# beyondsteps architecture

The React and TypeScript PWA runs on Amplify Hosting. The customer and merchant applications share the same API and transaction engine. Locally, Vite serves the API against a file-backed repository. On AWS, API Gateway verifies Cognito access tokens before invoking Lambda. The Lambda uses a DynamoDB table with composite keys and optimistic version checks. The SAM template is JSON-formatted YAML.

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
```

## State and inventory

An offer starts with an inventory allocation. A reservation transaction checks the offer version, decreases remaining stock, writes the journey, inserts one visitor–offer lock, registers a deadline, and records the request ID and lookup references. A server-controlled clock governs every expiry check. The worker sweeps due reservations every five minutes. Cancellation and unused reward expiry restore one unit. Redemption consumes its unit permanently. A competing write retries against fresh versions.

A journey holds a snapshot of its terms. GPS uses timestamped foreground fixes, reported accuracy, Haversine distance and a destination radius. A low-confidence arrival can switch to pickup. A pickup becomes a fulfilled visit only when venue staff confirm collection. GPS estimates cannot establish how someone travelled.

Each coupon belongs to a single journey. The server stores a SHA-256 digest of a rotating 96-bit random code with a two-minute lifetime. A confirm transaction updates the journey, inserts a unique redemption and releases its lock. Clients receive the code only on issue. Token lookup entries have DynamoDB TTL. Expiry checks run even when TTL cleanup is delayed.

## Identity and privacy

Cognito authorization-code flow uses PKCE and a public client. Session storage is managed by oidc-client-ts. Only the API Gateway JWT actor may act on a live journey. Each merchant operation checks an administrator-assigned venue membership. The demo uses a random workspace capability shared by the two demo roles. Treat its counter link as private. Demo requests cannot select the live partition.

Only the latest accepted GPS reading and an estimated distance are saved. Completion, cancellation and expiry clear the reading. Erasing a journey's location from Profile also resets its distance. The local JSON store is development data, stored under the ignored .local directory. Merchant dashboards return aggregate counts. The application does not log location samples or coupon strings.

## External services

MapLibre shows OpenStreetMap tiles with attribution. Maps need internet access. A demo route is a labelled straight line. Authenticated route previews request Amazon Location pedestrian geometry and show a labelled straight-line estimate if the provider fails. Current weather and US AQI come from Open-Meteo and CAMS for a selected neighbourhood. The live adapter caches responses for 15 minutes and includes timestamps and stale or unavailable states. The free Open-Meteo service is used for this noncommercial college project. [Open-Meteo terms](https://open-meteo.com/en/terms)

Front-end photos are original AI-generated illustrations of fictional venues and food, saved under apps/web/public/art. Plus Jakarta Sans and Inter are bundled from Fontsource under the SIL Open Font License. Lucide supplies the interface icons. AWS SDK v3, oidc-client-ts, MapLibre, qrcode and ZXing handle service access, sign-in, mapping, coupon generation and camera decoding. npm records exact dependency versions in package-lock.json.

