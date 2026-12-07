import 'dart:async';
import 'dart:convert';
import 'dart:math';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:web_socket_channel/io.dart';

import '../api/api_client.dart';
import '../api/models.dart';
import '../auth/auth_controller.dart';
import '../config.dart';

/// Connection to /api/ws. One per signed-in session.
/// - authenticates with the bearer token in the upgrade request
/// - reconnects with exponential backoff + jitter (1 s → 30 s), resubscribing automatically
/// - GPS fixes go over the socket when it's open (cheaper than HTTP on a weak 3G link)
/// The server already subscribes drivers to `user:<id>` and `driver:<id>`, so offers arrive without asking.
class LiveSocket extends Notifier<bool> {
  IOWebSocketChannel? _ch;
  StreamSubscription<dynamic>? _sub;
  Timer? _retry;
  int _attempt = 0;
  bool _closed = false;
  late StreamController<LiveEvent> _events;
  final _channels = <String>{};

  /// Live events for anyone who wants them (home screen, job screen, chat).
  Stream<LiveEvent> get events => _events.stream;

  @override
  bool build() {
    // Rebuilt when the signed-in user changes: a new account gets a new, freshly authenticated socket.
    ref.watch(authProvider.select((a) => a.userId));
    _closed = false;
    _attempt = 0;
    _events = StreamController<LiveEvent>.broadcast();
    final events = _events;
    ref.onDispose(() {
      _closed = true;
      _retry?.cancel();
      _sub?.cancel();
      _ch?.sink.close();
      _ch = null;
      events.close();
    });
    Future.microtask(_connect);
    return false;
  }

  Future<void> _connect() async {
    if (_closed) return;
    final token = await ref.read(sessionStoreProvider).read();
    if (token == null) return;
    try {
      final ch = IOWebSocketChannel.connect(
        AppConfig.wsUrl,
        headers: {'Authorization': 'Bearer $token'},
        pingInterval: const Duration(seconds: 20),
        connectTimeout: const Duration(seconds: 10),
      );
      await ch.ready;
      _ch = ch;
      _attempt = 0;
      state = true;
      if (_channels.isNotEmpty) _send({'type': 'subscribe', 'channels': _channels.toList()});
      _sub = ch.stream.listen(
        (raw) {
          try {
            final j = jsonDecode(raw as String) as Json;
            final e = LiveEvent.parse(j);
            if (e != null) _events.add(e);
          } catch (_) {/* ignore malformed frames */}
        },
        onDone: _scheduleReconnect,
        onError: (_) => _scheduleReconnect(),
        cancelOnError: true,
      );
    } catch (_) {
      _scheduleReconnect();
    }
  }

  void _scheduleReconnect() {
    if (_closed) return;
    state = false;
    _sub?.cancel();
    _ch = null;
    _retry?.cancel();
    final base = min(30, pow(2, _attempt).toInt());
    _attempt++;
    _retry = Timer(Duration(milliseconds: base * 1000 + Random().nextInt(500)), _connect);
  }

  /// Reconnect now (app resumed, network came back).
  void kick() {
    if (state || _closed) return;
    _retry?.cancel();
    _attempt = 0;
    _connect();
  }

  void subscribe(String channel) {
    if (_channels.add(channel) && state) _send({'type': 'subscribe', 'channels': [channel]});
  }

  void unsubscribe(String channel) {
    if (_channels.remove(channel) && state) _send({'type': 'unsubscribe', 'channels': [channel]});
  }

  /// Returns false when the socket is down, so the caller can fall back to HTTP.
  bool sendGps(double lat, double lng, double heading, double speed, double accuracy) {
    if (!state) return false;
    _send({'type': 'gps', 'lat': lat, 'lng': lng, 'heading': heading.clamp(0, 360), 'speed': speed.clamp(0, 80), 'accuracy': accuracy.clamp(0, 5000)});
    return true;
  }

  void _send(Map<String, Object?> m) => _ch?.sink.add(jsonEncode(m));
}

final liveSocketProvider = NotifierProvider<LiveSocket, bool>(LiveSocket.new);

/// Convenience stream of events (auto-reconnecting underneath).
final liveEventsProvider = StreamProvider<LiveEvent>((ref) => ref.watch(liveSocketProvider.notifier).events);
