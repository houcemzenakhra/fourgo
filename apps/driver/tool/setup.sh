#!/usr/bin/env bash
# One-time setup: generates the native Android/iOS projects around lib/ (flutter create never overwrites
# existing files, so android/app/src/main/AndroidManifest.xml from this repo is kept), then adds the
# iOS permission strings and background location mode.
set -euo pipefail
cd "$(dirname "$0")/.."
flutter create . --org dz.fourgo --project-name fourgo_driver --platforms android,ios
flutter pub get

PLIST=ios/Runner/Info.plist
if [[ -f "$PLIST" && "$(uname)" == "Darwin" ]]; then
  pb() { /usr/libexec/PlistBuddy -c "$1" "$PLIST" 2>/dev/null || true; }
  pb "Add :NSLocationWhenInUseUsageDescription string Fourgo uses your location to send you nearby jobs and show customers your van on the way."
  pb "Add :NSLocationAlwaysAndWhenInUseUsageDescription string While you're online, Fourgo keeps sharing your location with the customer even when the app is in the background."
  pb "Add :NSCameraUsageDescription string Take photos of items at pickup and drop-off as proof of delivery."
  pb "Add :NSPhotoLibraryUsageDescription string Attach photos of documents and items."
  pb "Add :UIBackgroundModes array"
  pb "Add :UIBackgroundModes:0 string location"
  pb "Add :LSApplicationQueriesSchemes array"
  pb "Add :LSApplicationQueriesSchemes:0 string comgooglemaps"
  pb "Add :LSApplicationQueriesSchemes:1 string waze"
  pb "Add :LSApplicationQueriesSchemes:2 string tel"
  echo "✓ iOS Info.plist updated"
fi
# Android: geolocator needs minSdk 21+ and compileSdk 35+ (already the Flutter default).
echo "✓ Ready. Run: flutter run --dart-define=API_URL=http://10.0.2.2:3000"
