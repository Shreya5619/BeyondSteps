# BeyondSteps

> Walk a little more. Live a little better.

BeyondSteps is a walking-reward platform that turns everyday restaurant visits into healthier local journeys. Customers discover nearby places, walk toward them, preorder food, unlock rewards, and support independent businesses. Restaurants get new local customers, better preorder planning, and useful journey insights.

## What makes BeyondSteps different

- **Walking with a destination** — movement is connected to a real café, bakery, or restaurant instead of an abstract step count.
- **Real-world rewards** — complete a walking goal, verify arrival, and unlock a coupon at the destination.
- **Personalized discovery** — search by cuisine, diet, distance, accessibility, offers, and personal preferences.
- **AI restaurant assistant** — describe what you want naturally and receive matching local recommendations.
- **Bengaluru restaurant directory** — discover four plant-forward and balanced restaurants with dish descriptions, dietary and allergen notes, serving temperature, price, calories and protein. See the [restaurant catalog guide](docs/restaurant-catalog.md) for addresses, source links, nutrition notes and image details.
- **Pedestrian-first routing** — preview walking routes, turn-by-turn cues, route alternatives, ETA, distance, and compass heading.
- **Live journey progress** — verified GPS distance, remaining walking goal, speed, GPS quality, helpful route guidance, and arrival confirmation.
- **Optional Wear OS journey tracking** — pair a compatible watch to a signed-in walk, keep recording through a foreground watch service, and sync samples to the same server-verified journey. See the [Wear OS setup guide](docs/WEAR-OS.md).
- **Preorders** — customers can secure their meal before arriving; restaurants can plan inventory and preparation in advance.
- **Browser push notifications** — opt-in journey updates, completion reminders, coupon expiry, engagement messages, and campaign notifications.
- **Local business growth loop** — restaurants publish offers and walking challenges, welcome arrivals, confirm redemptions, and learn what brings people back.
- **Road Intelligence** — walkers can report lighting, safety, potholes, traffic, footpath, or street-dog issues; admins can review route quality and GPS evidence.
- **Privacy-aware location sharing** — location sharing with restaurants is optional and journey location data is cleared according to the journey lifecycle.
- **Responsive experience** — customer journeys use mobile-friendly tabs for Progress & map, Preorder, Report, and Notifications.

## Real field test: preferences generate new routes

These screenshots are from a real BeyondSteps field test. With the same 1 km walking goal, changing the customer's route preference generated a different pedestrian route rather than reusing a static path. The balanced preference used distance, turns, and recent walker feedback; switching to distance and turns produced a shorter route.

**Balanced distance, turns, and recent walker feedback — 2.05 km planned**

![Field test route generated with the balanced distance, turns, and recent walker feedback preference](docs/images/route-preference-field-test-balanced.jpg)

**Distance and turns — 1.34 km planned**

![Field test route regenerated with the distance and turns preference](docs/images/route-preference-field-test-distance-turns.jpg)

## Customer journey

1. Discover a nearby restaurant, café, or bakery.
2. Choose an offer and walking goal.
3. Preview a pedestrian route and review the destination.
4. Add a preorder so the restaurant can prepare ahead.
5. Start the journey and follow progress on the map.
6. Receive optional browser notifications while walking.
7. Reach the walking quota to unlock the coupon, then continue to the restaurant (or travel another way) before the coupon deadline and tap **Reached**.
8. Redeem at the counter and discover the next place.

## Coupon validity

Coupons have restaurant-configured purchase validity, a route-based walking window, and a separate redemption window after arrival. Reaching the walking quota unlocks the coupon immediately; a fresh location inside the restaurant geofence plus the **Reached** action is required before a redemption code can be issued. See the [Coupon validity and lifecycle guide](docs/coupon-lifecycle.md) for formulas, state transitions, retry rules and notifications.

## Walking verification strategy

BeyondSteps verifies a walk from server-recorded GPS evidence, not from route obedience. Walkers can take detours, loops, breaks, and dynamically recalculated alternatives. Current route geometry is kept as navigation context and its version is attached to GPS samples; route adherence never contributes to the confidence score.

The backend tracks raw displacement, accuracy-filtered displacement, and verified walking distance separately. It rejects duplicate or out-of-order timestamps, invalid fixes, coordinate jumps that exceed plausible movement plus reported uncertainty, and displacement across long sampling gaps. Small movements inside an accuracy-aware noise threshold are treated as GPS drift. Only supported walking-speed segments contribute to the reward distance; the remaining target uses verified distance.

Completion uses two independent checks: a configurable confidence score and mandatory reward conditions. Confidence weights are speed consistency 30%, GPS quality 25%, tracking continuity 20%, movement plausibility 15%, and distance/duration consistency 10%. Classifications are Verified at 80–100, Needs additional verification at 60–79, and Not verified below 60. Reaching the verified walking target unlocks the coupon and triggers a celebration plus an opt-in push notification. Live redemption codes remain locked until the customer reaches the restaurant within the coupon deadline and confirms arrival with an accuracy-aware GPS fix; arrival also produces the walk score and route feedback prompt. Prototype demo journeys support route feedback and coupon redemption; the merchant preview and completed coupon clearly label a simulated journey as **DEMO COUPON**.

The customer walking report shows verified distance, GPS quality, movement consistency, continuity, destination verification, score breakdown, and human-readable findings. Admin → Past Routes exposes the complete session metrics, GPS quality and coverage, speed profile, eligibility reasons, destination check, and optional route-version diagnostics. Live GPS trails require the Cognito `beyondsteps-admins` group. Thresholds live in backend `verificationConfig` and are experimental. Demo sessions remain fully explorable, including route feedback and coupon redemption; simulated reward claims are visibly labeled as demo. See [Walking verification and evidence](docs/walking-verification.md) for metric definitions, edge-case handling and test coverage.

## Restaurant experience

Restaurants can:

- Create a restaurant profile, location, and editable menu with prices, dietary labels, allergens, optional calories and protein per serving, and whether each dish is served hot.
- Ask the Bedrock restaurant assistant for nearby hot dishes, lower-calorie meals, or high-protein options. It matches menu details and displays specific dishes; the restaurant catalog guide distinguishes published nutrition data from prototype estimates.
- Publish offers and walking challenges.
- Receive and manage customer preorders.
- See incoming walkers and shared locations when customers choose to share them.
- Confirm pickup and coupon redemption securely.
- Review orders, reservations, arrivals, redemptions, distance walked, and campaign performance.
- Use preorder demand to prepare more accurately and serve customers faster.

## Main customer areas

- **Landing page** — product story, walking loop, local business loop, architecture overview, feature showcase, and customer/restaurant entry points.
- **Explore** — restaurant discovery, filtering, map/list browsing, offers, and AI recommendations.
- **Journey** — progress, route map, turn cues, ETA, preorder, road reports, notifications, GPS status, and arrival confirmation.
- **Wallet** — current and past rewards, journey status, expiry times, and coupon management.
- **Reward** — redemption details and post-walk feedback.
- **Profile** — account details, notification preferences, and location-data controls.
- **Leaderboard** — friendly progress and local movement motivation.

## Technical architecture

The `web-platform` directory contains the React/Vite PWA and its serverless AWS backend. The backend runs as API Gateway endpoints and AWS Lambda functions rather than a separately hosted server:

```text
React PWA
  ├─ Amazon Cognito authentication
  ├─ API Gateway
  ├─ AWS Lambda transaction engine
  │    ├─ DynamoDB operational data
  │    ├─ Amazon Location pedestrian routes
  │    ├─ Amazon Bedrock restaurant assistant
  │    ├─ Web Push + VAPID notifications
  │    └─ Amazon S3 restaurant photos
  ├─ EventBridge scheduled jobs
  └─ CloudWatch logging and failure monitoring
```

The browser notification system delivers directly through browser push services using `web-push` and VAPID. Amazon SNS is provisioned for existing infrastructure compatibility but is not used for browser push delivery.

## Local development

Requirements: Node.js, npm, and configured AWS credentials for live AWS integrations.

```powershell
cd web-platform
npm install
npm run dev
```

Useful commands:

```powershell
npm run typecheck   # TypeScript validation
npm test            # Unit tests
npm run test:e2e    # Browser tests
npm run build       # Production build and Lambda bundle
npm run deploy      # AWS deployment
```

## Browser push notifications

Generate VAPID credentials once and retain them for future deployments:

```powershell
cd web-platform
node scripts/setup-push.mjs mailto:your-monitored-email@example.com
npm run deploy
```

This creates the gitignored file `.local/push-parameters.json`. Keep it private. Changing the VAPID keys requires users to subscribe again. Production browser push requires HTTPS. Users must explicitly click **Enable notifications** on each browser/device.

See [browser-push.md](docs/browser-push.md) for delivery behavior, platform limits, and the acceptance checklist.

## AWS deployment notes

The deployment script packages the application and deploys `web-platform/infra/template.yaml` through CloudFormation. This provisions the serverless AWS backend and related resources. Production deployments need:

- AWS credentials and the intended AWS region configured.
- A deployed API and web application.
- Cognito, DynamoDB, API Gateway, Lambda, Location, Bedrock, S3, and EventBridge permissions configured by the stack/environment.
- HTTPS for the deployed web application.
- `USE_AWS_ROUTES=true` or the deployed Lambda runtime marker for live Amazon Location pedestrian routes.
- VAPID parameters configured for browser push.

## Documentation

- [Road Intelligence](docs/road-intelligence.md)
- [AWS architecture](docs/architecture.md)

## Product principles

BeyondSteps is designed around small, repeatable choices:

- Make movement feel useful, local, and rewarding.
- Give customers control over location sharing and notifications.
- Help independent restaurants plan for demand instead of simply receiving traffic.
- Treat route and GPS information as helpful signals, not absolute proof.
- Keep the next healthy action simple enough to start today.

