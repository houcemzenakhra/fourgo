import 'dart:async';
import 'dart:convert';

import 'package:connectivity_plus/connectivity_plus.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../api/api_client.dart';
import '../api/models.dart';

/// Job steps that must not be lost in a dead zone (a basement car park, the A1 between towns):
/// "arrived", "start_trip", "arrived_dropoff". If the request fails for lack of network they are
/// saved on the phone and sent in order as soon as the connection returns. Steps that need the server's
/// answer (accept, complete with PIN, photos) are never queued: the driver must see the real result.
class Outbox extends Notifier<List<Json>> {
  static const _key = 'fourgo.outbox';
  static const queueable = {'arrived', 'start_trip', 'arrived_dropoff'};
  StreamSubscription<List<ConnectivityResult>>? _net;
  bool _flushing = false;

  @override
  List<Json> build() {
    _load();
    _net = Connectivity().onConnectivityChanged.listen((r) {
      if (!r.contains(ConnectivityResult.none)) flush();
    });
    final t = Timer.periodic(const Duration(seconds: 20), (_) => flush());
    ref.onDispose(() {
      _net?.cancel();
      t.cancel();
    });
    return const [];
  }

  Future<void> _load() async {
    final p = await SharedPreferences.getInstance();
    final raw = p.getString(_key);
    if (raw != null) state = (jsonDecode(raw) as List).cast<Json>();
  }

  Future<void> _save() async {
    final p = await SharedPreferences.getInstance();
    await p.setString(_key, jsonEncode(state));
  }

  /// Send now; on a network failure, queue (when allowed) and report `queued: true`.
  Future<({Json? result, bool queued})> send(Json action) async {
    try {
      final r = await ref.read(apiClientProvider).post('/api/driver/action', action);
      return (result: r, queued: false);
    } on ApiException catch (e) {
      if (e.isOffline && queueable.contains(action['action'])) {
        state = [...state, {...action, 'queuedAt': DateTime.now().millisecondsSinceEpoch}];
        await _save();
        return (result: null, queued: true);
      }
      rethrow;
    }
  }

  Future<void> flush() async {
    if (_flushing || state.isEmpty) return;
    _flushing = true;
    try {
      while (state.isNotEmpty) {
        final next = Map<String, dynamic>.of(state.first)..remove('queuedAt');
        try {
          await ref.read(apiClientProvider).post('/api/driver/action', next);
        } on ApiException catch (e) {
          if (e.isOffline) break; // still no network: keep it
          // the server refused it (e.g. the job already moved on): drop it, the server state wins
        }
        state = state.sublist(1);
        await _save();
      }
    } finally {
      _flushing = false;
    }
  }
}

final outboxProvider = NotifierProvider<Outbox, List<Json>>(Outbox.new);
