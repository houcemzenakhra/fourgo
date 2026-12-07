import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/api/api_client.dart';
import '../../core/api/models.dart';
import '../../core/auth/auth_controller.dart';
import '../../core/live/live_socket.dart';
import '../../core/location/location_service.dart';
import '../../core/offline/outbox.dart';

/// The driver home: one GET /api/driver/state, then kept fresh by WebSocket events
/// (offer.new, offer.revoked, job.updated) with a slow 30 s poll as a safety net.
class HomeController extends AsyncNotifier<DriverState> {
  Timer? _poll;

  @override
  Future<DriverState> build() async {
    ref.watch(authProvider.select((a) => a.userId)); // start over for a different account
    ref.watch(liveSocketProvider.notifier); // and when the socket is recreated
    final sub = ref.read(liveSocketProvider.notifier).events.listen((e) {
      if (e is OfferEvent || e is OfferRevoked || e is JobUpdated) refresh();
    });
    // A reconnect may have missed events: refetch when the socket comes back.
    ref.listen(liveSocketProvider, (prev, connected) {
      if (connected && prev == false) refresh();
    });
    _poll = Timer.periodic(const Duration(seconds: 30), (_) => refresh());
    ref.onDispose(() {
      sub.cancel();
      _poll?.cancel();
    });
    return _fetch();
  }

  ApiClient get _api => ref.read(apiClientProvider);

  Future<DriverState> _fetch() async {
    final s = DriverState.fromJson(await _api.get('/api/driver/state'));
    ref.read(authProvider.notifier).setDriverStatus(s.driver.status);
    // Keep GPS in step with the online switch (e.g. after an app restart while online).
    final loc = ref.read(locationProvider.notifier);
    if (s.driver.online || s.active != null) {
      await loc.start();
    } else {
      await loc.stop();
    }
    return s;
  }

  Future<void> refresh() async {
    final next = await AsyncValue.guard(_fetch);
    if (!ref.mounted) return;
    // Keep showing the last good state if a background refresh fails (tunnel, dead zone).
    if (next.hasError && state.hasValue) return;
    state = next;
  }

  Future<void> setOnline(bool online) async {
    if (online) {
      final problem = await ref.read(locationProvider.notifier).ensurePermission();
      if (problem != null) {
        throw ApiException(400, switch (problem) {
          LocationProblem.serviceOff => 'Turn on location to go online.',
          LocationProblem.denied => 'Fourgo needs your location to send you nearby jobs.',
          LocationProblem.deniedForever => 'Location is blocked for Fourgo. Allow it in Settings to go online.',
        });
      }
      await ref.read(locationProvider.notifier).start();
    }
    await _api.post('/api/driver/action', {'action': online ? 'online' : 'offline'});
    if (!online && state.value?.active == null) await ref.read(locationProvider.notifier).stop();
    await refresh();
  }

  Future<String> accept(String jobId) async {
    await _api.post('/api/driver/action', {'action': 'accept', 'jobId': jobId});
    await refresh();
    return jobId;
  }

  Future<void> decline(String jobId) async {
    await _api.post('/api/driver/action', {'action': 'decline', 'jobId': jobId});
    await refresh();
  }

  /// Step through the job. Network-tolerant steps are queued offline (see Outbox).
  Future<bool> step(String jobId, String action, [Map<String, Object?> extra = const {}]) async {
    final r = await ref.read(outboxProvider.notifier).send({'action': action, 'jobId': jobId, ...extra});
    await refresh();
    return r.queued;
  }

  Future<void> startAssigned(String jobId) async {
    await _api.post('/api/driver/action', {'action': 'start_assigned', 'jobId': jobId});
    await ref.read(locationProvider.notifier).start();
    await refresh();
  }
}

final homeProvider = AsyncNotifierProvider<HomeController, DriverState>(HomeController.new);
