import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'app.dart';
import 'core/api/api_client.dart';
import 'core/auth/auth_controller.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  SystemChrome.setPreferredOrientations([DeviceOrientation.portraitUp]);
  runApp(ProviderScope(
    overrides: [
      unauthorizedHandlerProvider.overrideWith((ref) => () => ref.read(authProvider.notifier).expired()),
    ],
    child: const FourgoDriverApp(),
  ));
}
