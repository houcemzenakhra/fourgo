import 'dart:async';
import 'dart:io';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:geolocator/geolocator.dart';

import '../api/api_client.dart';
import '../config.dart';
import '../live/live_socket.dart';

enum LocationProblem { serviceOff, denied, deniedForever }

/// Streams GPS while the driver is online — including with the screen off, via an Android foreground
/// service notification and iOS background location updates — and stops completely when offline.
class LocationTracker extends Notifier<Position?> {
  StreamSubscription<Position>? _sub;
  DateTime _lastHttp = DateTime.fromMillisecondsSinceEpoch(0);

  @override
  Position? build() {
    ref.onDispose(() => _sub?.cancel());
    return null;
  }

  /// Ask for permission the way the stores require: explain first (UI), then "while in use", then "always".
  Future<LocationProblem?> ensurePermission() async {
    if (!await Geolocator.isLocationServiceEnabled()) return LocationProblem.serviceOff;
    var p = await Geolocator.checkPermission();
    if (p == LocationPermission.denied) p = await Geolocator.requestPermission();
    if (p == LocationPermission.denied) return LocationProblem.denied;
    if (p == LocationPermission.deniedForever) return LocationProblem.deniedForever;
    if (p == LocationPermission.whileInUse && Platform.isAndroid) {
      // Android 10+: background ("Allow all the time") is a second, separate prompt. Not fatal if refused:
      // the foreground service still reports while the notification is shown.
      await Geolocator.requestPermission();
    }
    return null;
  }

  Future<void> start() async {
    if (_sub != null) return;
    final LocationSettings settings = Platform.isAndroid
        ? AndroidSettings(
            accuracy: LocationAccuracy.high,
            distanceFilter: AppConfig.gpsDistanceFilterM,
            intervalDuration: AppConfig.gpsInterval,
            foregroundNotificationConfig: const ForegroundNotificationConfig(
              notificationTitle: 'Fourgo · You are online',
              notificationText: 'Sharing your location so customers can see you coming.',
              enableWakeLock: true,
              setOngoing: true,
            ),
          )
        : AppleSettings(
            accuracy: LocationAccuracy.bestForNavigation,
            activityType: ActivityType.automotiveNavigation,
            distanceFilter: AppConfig.gpsDistanceFilterM,
            pauseLocationUpdatesAutomatically: false,
            showBackgroundLocationIndicator: true,
            allowBackgroundLocationUpdates: true,
          );
    _sub = Geolocator.getPositionStream(locationSettings: settings).listen(_onFix, onError: (_) {});
  }

  Future<void> stop() async {
    await _sub?.cancel();
    _sub = null;
  }

  void _onFix(Position p) {
    state = p;
    if (p.accuracy > 200) return; // a cell-tower fix would make the van jump around the customer's map
    final viaSocket = ref.read(liveSocketProvider.notifier).sendGps(p.latitude, p.longitude, p.heading < 0 ? 0 : p.heading, p.speed < 0 ? 0 : p.speed, p.accuracy);
    // Socket down: fall back to HTTP, at most every 10 s to save data.
    if (!viaSocket && DateTime.now().difference(_lastHttp) > const Duration(seconds: 10)) {
      _lastHttp = DateTime.now();
      ref.read(apiClientProvider).post('/api/driver/action', {
        'action': 'gps', 'lat': p.latitude, 'lng': p.longitude, 'heading': p.heading < 0 ? 0 : p.heading,
      }).catchError((_) => <String, dynamic>{});
    }
  }
}

final locationProvider = NotifierProvider<LocationTracker, Position?>(LocationTracker.new);
