# Native phone hold — Open, Join, Hold, Check

One people door. Same words on every phone.

A browser tab and a PWA are not this hold. The existing [`/hold`](/hold) browser check and the laptop **Download Hold Pixel** pack stay as they are.

## What a person presses

1. Open the phone app **Pixel hold**
2. **Open**
3. **Join**
4. **Hold** — choose a passphrase and seal the key
5. **Check**
6. Read genesis `f1d193f62d54e982` back on a second channel

No Bun install. No `pixel init`. Genesis stays the one ceremony hash. Joining pays no PIX.

## What the phone keeps

- the crowned chain in app storage
- a sealed node key
- the same copy after the app is closed and opened again, then Check

This is a lab hold. It is not a full node: it does not serve the tip, listen for peers, or produce pixels. It is not a production L1. It is not an AWS-proof mesh.

## Android

The Android app is the hold the phone can keep. Build:

```bash
bun run phone-hold:bundle
cd phone-hold/android && ./gradlew assembleDebug
```

The bundle is built from source. It is not stored in the repo.

The debug APK is `phone-hold/android/app/build/outputs/apk/debug/app-debug.apk`.

## iPhone

The same door. Check is required. Hold while the app is open. Closed-app hold on iPhone is not claimed until it is proved on a device.

The Xcode project is `phone-hold/ios/PixelHold.xcodeproj`. This lab tree does not ship an App Store build.

## What stays on the laptop and in the browser

- `/hold` — phone browser check: Open, Join the public tip, Check the history
- `/hold` — Download Hold Pixel laptop pack
- `/wallet` — pay
