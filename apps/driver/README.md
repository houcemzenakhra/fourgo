# Fourgo Driver (Flutter)

The driver app: go online, get offers live, swipe to accept, navigate, proof photos, delivery PIN, earnings, and
"Plan my week" route chains. Talks to the same API as the web app (`apps/web`), contract in `packages/core/src/contract.ts`.

## Stack
- **Riverpod 3** (`Notifier` / `AsyncNotifier`, no code generation) — MVVM: screens watch controllers, controllers call the API.
- **go_router 18** with a `StatefulShellRoute` (Drive · Plan week · Earnings · Account) and auth redirects.
- **dio** with a bearer-token interceptor; token in **flutter_secure_storage** (Keychain / Keystore).
- **web_socket_channel** live connection (`/api/ws`): offers, job updates and chat arrive instantly; GPS goes up the same socket.
  Reconnects with exponential backoff, refetches on reconnect, and falls back to HTTP GPS when the socket is down.
- **geolocator** background location: Android foreground service + iOS background location mode, only while online.
- **Offline outbox** (`core/offline/outbox.dart`): "arrived", "start trip", "arrived at drop-off" are saved on the phone
  in a dead zone and replayed in order when the network returns. Accept / complete / photos always need the network.
- **flutter_map** with CARTO tiles; brand theme from the Fourgo design system (Atlas Navy, Sahara Orange, Route Teal).

## Run
```bash
cd apps/driver
./tool/setup.sh                       # once: generates android/ and ios/ projects, adds permissions
flutter run --dart-define=API_URL=http://10.0.2.2:3000     # Android emulator → local server
flutter run --dart-define=API_URL=https://<your-app>.vercel.app
flutter test
```
Demo driver: **0660 00 00 01**, code **123456** (local server with `SMS_PROVIDER=console`).

## Structure
```
lib/
  core/        api client + models, auth, live socket, GPS tracker, offline outbox, theme
  features/    auth · home (map, online switch, offer with countdown + swipe) · job (step flow) · earnings · plan · chat · onboarding · account
  widgets/     Fourgo mark, swipe-to-accept, countdown ring, charts
```
