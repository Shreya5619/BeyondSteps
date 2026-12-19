# BeyondSteps

> Walk a little more. Live a little better.

BeyondSteps is a walking-reward platform that turns everyday restaurant visits into healthier local journeys. Customers discover nearby places, walk toward them, preorder food, unlock rewards, and support independent businesses. Restaurants get new local customers, better preorder planning, and useful journey insights.

## What makes BeyondSteps different

- **Walking with a destination** — movement is connected to a real café, bakery, or restaurant instead of an abstract step count.
- **Real-world rewards** — complete a walking goal, verify arrival, and unlock a coupon at the destination.
- **Personalized discovery** — search by cuisine, diet, distance, accessibility, offers, and personal preferences.
- **AI restaurant assistant** — describe what you want naturally and receive matching local recommendations.
- **Pedestrian-first routing** — preview walking routes, turn-by-turn cues, route alternatives, ETA, distance, and compass heading.
- **Live journey progress** — GPS distance, distance remaining, walking speed, GPS accuracy, route adherence, and arrival confirmation.
- **Preorders** — customers can secure their meal before arriving; restaurants can plan inventory and preparation in advance.
- **Browser push notifications** — opt-in journey updates, completion reminders, coupon expiry, engagement messages, and campaign notifications.
- **Local business growth loop** — restaurants publish offers and walking challenges, welcome arrivals, confirm redemptions, and learn what brings people back.
- **Road Intelligence** — walkers can report lighting, safety, potholes, traffic, footpath, or street-dog issues; admins can review route quality and GPS evidence.
- **Privacy-aware location sharing** — location sharing with restaurants is optional and journey location data is cleared according to the journey lifecycle.
- **Responsive experience** — customer journeys use mobile-friendly tabs for Progress & map, Preorder, Report, and Notifications.

## Customer journey

1. Discover a nearby restaurant, café, or bakery.
2. Choose an offer and walking goal.
3. Preview a pedestrian route and review the destination.
4. Add a preorder so the restaurant can prepare ahead.
5. Start the journey and follow progress on the map.
6. Receive optional browser notifications while walking.
7. Confirm arrival and unlock the reward.
8. Redeem at the counter and discover the next place.

## Coupon validity

Coupons have restaurant-configured purchase validity, a route-based walking window, and a separate redemption window after arrival. See the [Coupon validity and lifecycle guide](docs/coupon-lifecycle.md) for formulas, state transitions, retry rules and notifications.

## Restaurant experience

Restaurants can:

- Create a restaurant profile, location, menu, dishes, prices, dietary labels, and allergen information.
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

The application is a React/Vite PWA with a serverless AWS backend:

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
cd Frontend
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
cd Frontend
node scripts/setup-push.mjs mailto:your-monitored-email@example.com
npm run deploy
```

This creates the gitignored file `.local/push-parameters.json`. Keep it private. Changing the VAPID keys requires users to subscribe again. Production browser push requires HTTPS. Users must explicitly click **Enable notifications** on each browser/device.

See [browser-push.md](docs/browser-push.md) for delivery behavior, platform limits, and the acceptance checklist.

## AWS deployment notes

The deployment script packages the application and deploys `infra/template.yaml` through CloudFormation. Production deployments need:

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

