import 'package:flutter_secure_storage/flutter_secure_storage.dart';

/// The session token lives in the Keychain / Android Keystore-backed storage, never in plain prefs.
class SessionStore {
  SessionStore([FlutterSecureStorage? storage]) : _s = storage ?? const FlutterSecureStorage();
  final FlutterSecureStorage _s;
  static const _key = 'fourgo.session';
  String? _cached;

  Future<String?> read() async => _cached ??= await _s.read(key: _key);
  Future<void> write(String token) async {
    _cached = token;
    await _s.write(key: _key, value: token);
  }

  Future<void> clear() async {
    _cached = null;
    await _s.delete(key: _key);
  }
}
