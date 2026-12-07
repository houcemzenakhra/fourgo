import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../api/api_client.dart';
import '../api/models.dart';

enum AuthStatus { unknown, signedOut, signedIn }

@immutable
class AuthState {
  const AuthState(this.status, {this.userId, this.name, this.driverStatus});
  final AuthStatus status;
  final String? userId, name, driverStatus;
  bool get approved => driverStatus == 'approved';
}

/// Result of entering the SMS code.
sealed class VerifyResult {}

class SignedIn extends VerifyResult {}

class NeedsName extends VerifyResult {}

class AuthController extends Notifier<AuthState> {
  @override
  AuthState build() {
    // A 401 anywhere (revoked session, suspended account) signs the driver out.
    Future.microtask(restore);
    return const AuthState(AuthStatus.unknown);
  }

  ApiClient get _api => ref.read(apiClientProvider);

  Future<void> restore() async {
    final token = await ref.read(sessionStoreProvider).read();
    if (token == null) {
      state = const AuthState(AuthStatus.signedOut);
      return;
    }
    try {
      final me = await _api.get('/api/me');
      final user = me['user'] as Json?;
      if (user == null || user['role'] != 'driver') {
        await signOut();
        return;
      }
      state = AuthState(AuthStatus.signedIn, userId: user['id'] as String, name: user['name'] as String, driverStatus: (me['driver'] as Json?)?['status'] as String?);
    } on ApiException catch (e) {
      // Offline at launch: keep the session and let screens show cached data / retry.
      state = e.isUnauthorized ? const AuthState(AuthStatus.signedOut) : AuthState(AuthStatus.signedIn, driverStatus: state.driverStatus ?? 'approved');
    }
  }

  Future<void> requestCode(String phone) => _api.post('/api/auth/otp', {'phone': phone, 'role': 'driver'});

  Future<VerifyResult> verify(String phone, String code, {String? name}) async {
    final r = await _api.post('/api/auth/verify', {
      'phone': phone, 'code': code, 'role': 'driver', 'transport': 'token', if (name != null && name.isNotEmpty) 'name': name,
    });
    if (r['needsName'] == true) return NeedsName();
    final user = r['user'] as Json;
    if (user['role'] != 'driver') {
      throw const ApiException(403, 'This number belongs to a customer account. Use the Fourgo app to book a van.');
    }
    await ref.read(sessionStoreProvider).write(r['token'] as String);
    state = AuthState(AuthStatus.signedIn, userId: user['id'] as String, name: user['name'] as String, driverStatus: (r['driver'] as Json?)?['status'] as String?);
    return SignedIn();
  }

  void setDriverStatus(String status) {
    if (status != state.driverStatus) state = AuthState(state.status, userId: state.userId, name: state.name, driverStatus: status);
  }

  Future<void> signOut() async {
    try {
      await _api.post('/api/auth/logout');
    } catch (_) {/* best effort */}
    await ref.read(sessionStoreProvider).clear();
    state = const AuthState(AuthStatus.signedOut);
  }

  /// Called by the API client on a 401: the session is gone server-side, no need to call logout.
  Future<void> expired() async {
    if (state.status != AuthStatus.signedIn) return;
    await ref.read(sessionStoreProvider).clear();
    state = const AuthState(AuthStatus.signedOut);
  }
}

final authProvider = NotifierProvider<AuthController, AuthState>(AuthController.new);
