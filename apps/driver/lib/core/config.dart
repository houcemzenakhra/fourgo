/// Build-time configuration:
///   flutter run --dart-define=API_URL=https://fourgo.vercel.app
/// Android emulator reaching a local server: --dart-define=API_URL=http://10.0.2.2:3000
abstract final class AppConfig {
  static const apiUrl = String.fromEnvironment('API_URL', defaultValue: 'http://10.0.2.2:3000');

  static Uri get wsUrl {
    final u = Uri.parse(apiUrl);
    return u.replace(scheme: u.scheme == 'https' ? 'wss' : 'ws', path: '/api/ws');
  }

  /// GPS: send a fix at most this often while online, and only after moving this far.
  static const gpsInterval = Duration(seconds: 4);
  static const gpsDistanceFilterM = 15;
}
