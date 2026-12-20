# BeyondSteps Wear OS companion

The Wear OS app pairs to one already authenticated BeyondSteps walk with a six-digit, five-minute code. The watch receives a journey-scoped bearer token; it never asks for a BeyondSteps password. Location samples are buffered in app-private storage and retried in batches. The backend recomputes walking distance from timestamped coordinates and ignores the watch's cumulative distance for coupon eligibility. Step count is display context only.

## Configure Android Studio

Install Android Studio with Android SDK Platform 35, JDK 17, and Gradle 8.9 (the version required by Android Gradle Plugin 8.7.3). Open this `wear-os` folder as a Gradle project and select JDK 17 in Gradle settings. Set a project Gradle property named `beyondstepsApiBaseUrl` to the deployed API root ending in `/watch`, for example `https://API_ID.execute-api.REGION.amazonaws.com/watch`. Do not commit real endpoints or credentials. The placeholder default intentionally cannot connect.

Build and install on a Wear OS emulator or watch from Android Studio. The project uses Kotlin, Compose for Wear OS, Health Services ExerciseClient, and fused location. The app needs location and activity recognition permission. A foreground service and ongoing notification are used during recording. Health Services step data is requested only when the walking exercise reports that steps are supported.

For emulator testing, create a Wear OS emulator with Google Play services, run the app, grant location/activity permissions, and set a simulated walking route in the emulator's Extended Controls > Location. Pair from a live web journey, start recording, then turn the emulator display off and confirm the journey continues to sync. Test offline recovery by disabling emulator networking briefly, walking the simulated route, restoring networking, and checking that the web distance catches up. These are instructions; emulator and physical-watch runs have not yet been performed in this workspace.

## End-to-end flow

1. On the web journey page, choose **Track with Wear OS smartwatch**, then start the journey.
2. Keep the six-digit pairing code visible and open BeyondSteps on the watch.
3. Enter the code, tap **Connect**, then **Start journey** and allow location/activity permissions.
4. The watch records while its screen is off using a foreground location/health service. It buffers samples locally and retries synchronization with exponential backoff.
5. The web journey polls the authoritative backend record. Arrival and coupon eligibility remain server decisions.

Switching back to phone tracking revokes the watch token and preserves journey distance and coupon deadlines. A watch app force-stop, OS termination, reboot, GPS denial, and physical-device background behavior are not claimed as verified. Wear OS emulator and physical-watch checks remain necessary before production release.

## Backend contract

- Cognito-authenticated web: `POST /live/journeys/{id}/watch/pair-code`
- Watch exchange: `POST /watch/pair` with `{ "code": "123456" }`
- Watch status: `GET /watch/status` with the returned bearer token
- Watch samples: `POST /watch/journeys/{id}/samples`
- User disconnect: `POST /live/journeys/{id}/watch/disconnect`

The watch API route has no Cognito authorizer; every protected operation requires an unguessable 256-bit bearer token stored only as an Android Keystore-encrypted value. Pair codes are one use and expire after five minutes. Pairing attempts have a bounded rate. Never log pairing codes or watch tokens.
