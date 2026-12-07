import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'core/live/live_socket.dart';
import 'core/offline/outbox.dart';
import 'core/theme.dart';
import 'router.dart';

class FourgoDriverApp extends ConsumerStatefulWidget {
  const FourgoDriverApp({super.key});
  @override
  ConsumerState<FourgoDriverApp> createState() => _FourgoDriverAppState();
}

class _FourgoDriverAppState extends ConsumerState<FourgoDriverApp> with WidgetsBindingObserver {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState s) {
    // Back in the foreground: reconnect immediately instead of waiting for the backoff, and send queued steps.
    if (s == AppLifecycleState.resumed) {
      ref.read(liveSocketProvider.notifier).kick();
      ref.read(outboxProvider.notifier).flush();
    }
  }

  @override
  Widget build(BuildContext context) {
    final router = ref.watch(routerProvider);
    return MaterialApp.router(
      title: 'Fourgo Driver',
      debugShowCheckedModeBanner: false,
      theme: fourgoTheme(Brightness.light),
      darkTheme: fourgoTheme(Brightness.dark),
      routerConfig: router,
      supportedLocales: const [Locale('en'), Locale('fr'), Locale('ar')],
      localizationsDelegates: GlobalMaterialLocalizations.delegates,
    );
  }
}
