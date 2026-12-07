import 'dart:io';

import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../auth/session_store.dart';
import '../config.dart';
import 'models.dart';

/// An error the UI can show as-is: the server's own sentence ("This offer has expired").
class ApiException implements Exception {
  const ApiException(this.status, this.message);
  final int status;
  final String message;
  bool get isOffline => status == 0;
  bool get isUnauthorized => status == 401;
  @override
  String toString() => message;
}

final sessionStoreProvider = Provider<SessionStore>((ref) => SessionStore());

/// Called when the server rejects the session (revoked, suspended, expired). Wired to the auth controller.
final unauthorizedHandlerProvider = Provider<void Function()>((ref) => () {});

final apiClientProvider = Provider<ApiClient>((ref) {
  return ApiClient(ref.watch(sessionStoreProvider), () => ref.read(unauthorizedHandlerProvider)());
});

class ApiClient {
  ApiClient(this._session, this._onUnauthorized)
      : _dio = Dio(BaseOptions(
          baseUrl: AppConfig.apiUrl,
          connectTimeout: const Duration(seconds: 10),
          receiveTimeout: const Duration(seconds: 20),
          headers: {'Accept': 'application/json', 'X-Client': 'fourgo-driver/1.0.0'},
        )) {
    _dio.interceptors.add(InterceptorsWrapper(onRequest: (o, h) async {
      final t = await _session.read();
      if (t != null) o.headers['Authorization'] = 'Bearer $t';
      h.next(o);
    }));
  }

  final Dio _dio;
  final SessionStore _session;
  final void Function() _onUnauthorized;

  Future<Json> get(String path, [Map<String, dynamic>? query]) => _send(() => _dio.get<Object>(path, queryParameters: query));
  Future<Json> post(String path, [Object? body]) => _send(() => _dio.post<Object>(path, data: body));
  Future<Json> patch(String path, [Object? body]) => _send(() => _dio.patch<Object>(path, data: body));

  /// Upload a compressed photo; returns its storage URL.
  Future<String> upload(File file, {String kind = 'proof'}) async {
    final form = FormData.fromMap({
      'kind': kind,
      'file': await MultipartFile.fromFile(file.path, filename: 'photo.jpg', contentType: DioMediaType('image', 'jpeg')),
    });
    final r = await _send(() => _dio.post<Object>('/api/uploads', data: form, options: Options(sendTimeout: const Duration(seconds: 60))));
    return r['url'] as String;
  }

  Future<Json> _send(Future<Response<Object>> Function() call) async {
    try {
      final r = await call();
      final data = r.data;
      return data is Json ? data : <String, dynamic>{};
    } on DioException catch (e) {
      final status = e.response?.statusCode ?? 0;
      final data = e.response?.data;
      final msg = data is Json && data['error'] is String
          ? data['error'] as String
          : status == 0
              ? 'No connection. Check your mobile data.'
              : 'Something went wrong. Please try again.';
      if (status == 401) _onUnauthorized();
      throw ApiException(status, msg);
    }
  }
}
