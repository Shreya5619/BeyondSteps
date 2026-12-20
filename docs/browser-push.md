# Browser notifications

Signed-in customers opt in with **Enable notifications** on their journey page or Profile. Permission is requested only on a click. Each browser subscription is associated with the authenticated account. Disable removes that browser's subscription; signing out also disables it. Demo mode does not subscribe or send push messages.

The service uses the established `web-push` package and VAPID to deliver directly to browser push services. SNS is not used for browser delivery. The public key is returned by the authenticated configuration endpoint; the private key stays in the backend environment.

## Configure and deploy

From `web-platform`, run `node scripts/setup-push.mjs mailto:YOUR_REAL_CONTACT_ADDRESS`. This creates `.local/push-parameters.json` (gitignored) without printing private keys. Use a real monitored contact address or HTTPS contact URL. The script refuses to overwrite existing keys. Back up this file securely; changing keys requires users to subscribe again.

The existing `npm run deploy` script deploys the serverless AWS backend and web app, passing this file to CloudFormation when present. The template maps `VapidPublicKey`, `VapidPrivateKey` (NoEcho), and `VapidSubject` to Lambda environment variables. Without configuration the UI explains that notifications are unavailable. This implementation does not automatically deploy or enable notifications on users' devices.

## Progress and browser limits

Starting a journey sends a notification. Accepted GPS sample uploads update it when the whole-number percentage changes. One stable tag per journey replaces earlier progress without requesting another sound. A ten-segment text bar, percentage, and distance provide a portable fallback: browser notifications do not expose an HTML or native progress-bar control. Completion, cancellation, and expiry replace the same notification. Clicking opens the journey or reward; an existing matching window is focused.

Notifications show the last synced distance, not estimated background movement. The journey page keeps its GPS watch registered while backgrounded, but browsers may suspend it, pause uploads, or terminate the page. Leaving the journey page still stops tracking. Service workers cannot run continuous background geolocation. Reliable screen-off tracking and a native ongoing progress notification require a native mobile app. Push reminders can still arrive while the page is closed.

HTTPS is required (localhost is allowed for development). On iOS/iPadOS, open the installed Home Screen web app before enabling push. Presentation, tag replacement, persistence, and delivery timing depend on the browser and OS.

## Scheduling and reliability

EventBridge checks coupons every 15 minutes, engagement daily, and campaigns hourly. The five-minute expiry job also retries the latest journey state. Inactivity still means no journey created in 14 days. Campaigns live in `live#campaigns` and use `title` and `message`.

Delivery records are per browser and notification occurrence, with a 60-second concurrency lease and 35-day TTL. Successful sends are marked only after acceptance by the push service; transient errors remain retryable. HTTP 404/410 removes stale subscriptions. A crash after acceptance can cause a duplicate, which the stable display tag helps replace. There is no guarantee that OS settings allow display. Scheduled sends currently run in the existing Lambda; large recipient counts should move to a queued worker before scaling beyond its execution timeout.

## Device acceptance check

After deployment, sign in on a supported browser, enable notifications, and start a journey. Confirm the initial notification, walk until a GPS upload changes the percentage, then check replacement, completion, click-through, disable, and sign-out. Check a second account receives none of the first account's reminders. Repeat on a Home Screen iPhone/iPad app. Unit tests mock browser delivery; they do not establish actual device receipt.

References: [Notification options](https://developer.mozilla.org/en-US/docs/Web/API/ServiceWorkerRegistration/showNotification), [Web Push on iOS/iPadOS](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/).
