# Coupon validity and lifecycle

This guide describes BeyondSteps coupon validity from offer publication through redemption. The rules are enforced by the backend and displayed in the customer and restaurant interfaces.

## Offer availability and purchase validity

An offer's `start` and `end` timestamps define when customers may reserve it. This campaign availability period is separate from the validity period of each purchased coupon.

Restaurants configure coupon validity using 1, 3, 7, 14, or 30 days. New offers default to 7 days. The customer sees this duration before purchase. At purchase, the backend snapshots the duration and calculates an absolute UTC expiry:

```ts
purchaseExpiresAt = purchasedAt + validityDays * 24 * 60 * 60 * 1000
```

Editing the offer later does not change coupons already purchased. Existing journey records without `purchaseExpiresAt` use their stored `expires` value as a compatibility fallback.

## Walking activation window

Purchasing a coupon creates a reserved journey. The customer can start the walk before the purchase validity expires. At the first start, the backend stores the start time and estimated route duration, then calculates one fixed activation deadline:

```ts
journeyValidityMinutes = Math.max(
  60,
  estimatedWalkingMinutes * 2 + 30
)

journeyExpiresAt = journeyStartedAt + journeyValidityMinutes * 60 * 1000
```

Examples: a 10 minute estimate gives 60 minutes; 25 minutes gives 80 minutes; 45 minutes gives 120 minutes. The deadline is not reset if the route or ETA later changes. If no route ETA is available, the backend estimates walking time from the planned distance using 80 metres per minute.

The original purchase expiry remains on the coupon record. If it passes after a walk has started, the active journey keeps its activation deadline. Missing GPS updates alone do not mark the journey fraudulent; normal journey verification still checks distance, destination proximity, and session signals at completion.

## Arrival and redemption

Reaching the server-verified walking quota unlocks the coupon immediately, even if the customer is still some distance from the restaurant. The coupon appears in the wallet and the customer is encouraged to continue on foot or use another mode of travel to reach the restaurant before the original purchase expiry. A celebration and optional browser push announce the unlock.

The unlocked coupon cannot be redeemed yet. At the restaurant, the customer taps **Reached**; the backend checks a fresh GPS fix against the accuracy-aware restaurant geofence, records the walk score and offers route feedback. Only after that arrival confirmation can a redemption code be issued. The backend then starts a separate 60 minute redemption window:

```ts
redemptionExpiresAt = verifiedArrivalAt + 60 * 60 * 1000
```

The wallet and reward page show the deadline. A restaurant redemption code is short lived and can be refreshed; it cannot outlive the redemption window. Redemption checks coupon ownership, venue association, current state, code expiry, and coupon expiry. The final state update is atomic, preventing duplicate redemption.

## State mapping

The database retains the existing journey state values to keep current routes and records compatible:

| Lifecycle meaning | Stored journey state | Description |
| --- | --- | --- |
| Purchased | `reserved` | Coupon is in the wallet and ready to start before purchase expiry. |
| Activated | `active` | Walking journey has started; its fixed ETA based window applies. |
| Unlocked, not arrived | `available` | Walking quota is complete; coupon is visible but code issuance is locked until arrival. The original purchase deadline still applies. |
| Arrived | `available` | Restaurant geofence passed and arrival recorded; redemption window is open. |
| Redeemed | `used` | Restaurant confirmed redemption; coupon cannot be reused. |
| Expired | `expired` | Relevant purchase, activation, or redemption deadline ended. |
| Cancelled | `cancelled` or returned to `reserved` | Cancelling an eligible walk returns the coupon to its reserved state. |

## Cancellation, timeout, and retry

- Cancelling a walk before purchase expiry returns the same coupon to `reserved` and keeps the original purchase deadline.
- If the walking activation window expires while the coupon's purchase validity remains, the coupon returns to `reserved` for another attempt.
- Retry reuses the coupon and does not allocate another offer slot. Only one active walking journey per customer is allowed.
- If the purchase validity has expired, retry is rejected and the coupon expires.
- Once arrival is verified in time, the full 60 minute redemption window is honoured even if the purchase validity ended during the walk.
- If the redemption window expires without redemption, the coupon expires. It is not reactivated for another walk after arrival.
- Preorder cancellation and refunds are not coupled to coupon validity. The current app has no payment ledger or automatic refund flow.

## Customer and restaurant experience

Customers see offer validity before purchase, purchase/expiry timestamps in the wallet, the fixed journey deadline while walking, the coupon unlock and restaurant-arrival deadline, then the redemption deadline after reaching the restaurant. A still-valid reserved coupon can be started again after cancellation or activation timeout.

Restaurants configure validity alongside campaign dates and see campaign lifecycle counts and redemption analytics. Their changes affect future purchases only; the purchase record stores the duration snapshot.

## Notifications

The existing EventBridge notification worker supports reminders for an upcoming purchase expiry, an approaching journey deadline, successful unlock, an approaching redemption deadline, and successful redemption. Notifications use the user's existing Web Push subscription and delivery deduplication records. Browser and operating system notification settings still determine whether a notification is displayed.

