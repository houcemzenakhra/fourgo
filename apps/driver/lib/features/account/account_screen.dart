import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/auth/auth_controller.dart';
import '../../core/config.dart';
import '../../core/theme.dart';
import '../../widgets/fourgo_logo.dart';
import '../home/home_controller.dart';

class AccountScreen extends ConsumerWidget {
  const AccountScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final d = ref.watch(homeProvider).value?.driver;
    final t = Theme.of(context).textTheme;
    return Scaffold(
      appBar: AppBar(title: const Text('Account')),
      body: ListView(padding: const EdgeInsets.all(20), children: [
        if (d != null)
          Card(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Row(children: [
                CircleAvatar(radius: 28, backgroundColor: FG.orangeSoft, child: Text(d.name.isEmpty ? '?' : d.name[0], style: const TextStyle(color: FG.accentInk, fontSize: 22, fontWeight: FontWeight.w700))),
                const SizedBox(width: 14),
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(d.name, style: t.titleLarge),
                    Text('${d.vanModel} · ${d.plate} · ${d.vanSize} van', style: t.bodySmall),
                    Text('${d.rating.toStringAsFixed(2)}★ · ${d.jobsDone} jobs', style: t.bodySmall),
                  ]),
                ),
              ]),
            ),
          ),
        const SizedBox(height: 16),
        ListTile(leading: const Icon(Icons.description_outlined), title: const Text('Documents'), subtitle: const Text('Licence, registration, insurance'), onTap: () {}),
        ListTile(leading: const Icon(Icons.support_agent_outlined), title: const Text('Help & support'), subtitle: const Text('Call Fourgo operations, 7:00–23:00'), onTap: () {}),
        const Divider(height: 32),
        OutlinedButton(
          onPressed: () async {
            await ref.read(homeProvider.notifier).setOnline(false).catchError((_) {});
            await ref.read(authProvider.notifier).signOut();
          },
          child: const Text('Sign out'),
        ),
        const SizedBox(height: 32),
        const Center(child: FourgoMark(size: 36)),
        const SizedBox(height: 8),
        Center(child: Text('Fourgo Driver 1.0.0 · ${Uri.parse(AppConfig.apiUrl).host}', style: t.bodySmall)),
      ]),
    );
  }
}
