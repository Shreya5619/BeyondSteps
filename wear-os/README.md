# BeyondSteps Wear OS companion

The Wear OS app pairs to one already authenticated BeyondSteps walk with a six-digit, five-minute code. The watch receives a journey-scoped bearer token; it never asks for a BeyondSteps password. Location samples are buffered in app-private storage and retried in batches. The serverless AWS backend recomputes walking distance from timestamped coordinates and ignores the watch's cumulative distance for coupon eligibility. Step count is display context only.

## Backend: already hosted

The watch companion uses the same deployed BeyondSteps backend as the web app. The API is hosted by AWS API Gateway and AWS Lambda, with journey data stored in DynamoDB. You do not need to run or host another backend for the watch app; point its build at the existing API URL.

The current BeyondSteps API base URL is:

```text
https://v7drpb8i4e.execute-api.us-east-1.amazonaws.com
```

The watch app needs `/watch` appended to that URL. If the deployment or AWS account changes, retrieve the API base URL from the CloudFormation stack output named `ApiUrl`:

```powershell
aws cloudformation describe-stacks --stack-name beyondsteps --region us-east-1 --query "Stacks[0].Outputs[?OutputKey=='ApiUrl'].OutputValue" --output text
```

## Configure Android Studio

Install Android Studio with Android SDK Platform 35, JDK 17, and Gradle 8.9 (the version required by Android Gradle Plugin 8.7.3). Open this `wear-os` folder as a Gradle project and select JDK 17 in Gradle settings. Set a project Gradle property named `beyondstepsApiBaseUrl` to the existing API URL ending in `/watch`, for example `https://v7drpb8i4e.execute-api.us-east-1.amazonaws.com/watch`. The placeholder default intentionally cannot connect.

The project uses Kotlin, Compose for Wear OS, Health Services ExerciseClient, and fused location. The app needs location and activity recognition permission. A foreground service and ongoing notification are used during recording. Health Services step data is requested only when the walking exercise reports that steps are supported.

## Build and install with ADB

Build the debug APK from Android Studio, or from PowerShell with Gradle 8.9 available on `PATH`:

```powershell
cd wear-os
gradle.bat assembleDebug "-PbeyondstepsApiBaseUrl=https://v7drpb8i4e.execute-api.us-east-1.amazonaws.com/watch"
```

The APK is written to `app/build/outputs/apk/debug/app-debug.apk`. ADB installs the APK onto the Wear OS watch (the command is run on your computer; the watch is the target device).

For wireless debugging, enable Developer options and Wireless debugging on the watch. Put the watch and computer on the same Wi-Fi network, then use the IP address and ports shown by the watch:

```powershell
adb pair WATCH_IP:PAIRING_PORT
adb connect WATCH_IP:DEBUG_PORT
adb devices -l
```

Enter the pairing code requested by `adb pair`. Copy the exact device ID listed by `adb devices -l` into the install and launch commands:

```powershell
adb -s WATCH_IP:DEBUG_PORT install -r .\app\build\outputs\apk\debug\app-debug.apk
adb -s WATCH_IP:DEBUG_PORT shell am start -n com.beyondsteps.watch/.MainActivity
```

Accept the location, activity recognition, and notification permission prompts on the watch. If ADB already lists the watch as `device`, skip the `adb pair` and `adb connect` commands and use the listed device ID with `-s`.

For emulator testing, create a Wear OS emulator with Google Play services, run the app, grant location/activity permissions, and set a simulated walking route in the emulator's Extended Controls > Location. Pair from a live web journey, start recording, then turn the emulator display off and confirm the journey continues to sync. Test offline recovery by disabling emulator networking briefly, walking the simulated route, restoring networking, and checking that the web distance catches up. These are instructions; emulator and physical-watch runs have not yet been performed in this workspace.

## End-to-end flow

1. On the web journey page, choose **Track with Wear OS smartwatch**, then start the journey.
2. Keep the six-digit pairing code visible and open BeyondSteps on the watch.
3. Enter the code, tap **Connect**, then **Start journey** and allow location/activity permissions.
4. The watch records while its screen is off using a foreground location/health service. It buffers samples locally and retries synchronization with exponential backoff.
5. The web journey polls the authoritative record from the serverless AWS backend. Arrival and coupon eligibility remain server decisions.

The watch's **Simulate arrival** control completes the paired journey through the watch API. It then replaces the progress and direction cards with the reward, a QR image, and its matching short-lived coupon code. This simulation path can issue a redeemable live coupon by explicit project design; it bypasses physical walking verification. The QR encodes exactly the displayed code. Use **Refresh code** if the two-minute code expires.

Switching back to phone tracking revokes the watch token and preserves journey distance and coupon deadlines. A watch app force-stop, OS termination, reboot, GPS denial, and physical-device background behavior are not claimed as verified. Wear OS emulator and physical-watch checks remain necessary before production release.

## Backend contract

- Cognito-authenticated web: `POST /live/journeys/{id}/watch/pair-code`
- Watch exchange: `POST /watch/pair` with `{ "code": "123456" }`
- Watch status: `GET /watch/status` with the returned bearer token
- Watch samples: `POST /watch/journeys/{id}/samples`
- Watch simulated arrival and coupon: `POST /watch/simulate-arrival` (returns a redeemable code and expiry)
- Watch coupon refresh: `POST /watch/reward`
- User disconnect: `POST /live/journeys/{id}/watch/disconnect`

The watch API route has no Cognito authorizer; every protected operation requires an unguessable 256-bit bearer token stored only as an Android Keystore-encrypted value. Pair codes are one use and expire after five minutes. Pairing attempts have a bounded rate. Never log pairing codes or watch tokens.
