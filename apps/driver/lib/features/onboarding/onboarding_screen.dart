import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:image_picker/image_picker.dart';

import '../../core/api/api_client.dart';
import '../../core/api/models.dart';
import '../../core/auth/auth_controller.dart';
import '../../core/theme.dart';
import '../../widgets/common.dart';

final onboardingProvider = FutureProvider.autoDispose<Driver>((ref) async {
  final r = await ref.read(apiClientProvider).get('/api/driver/onboarding');
  final d = Driver.fromJson(r['driver'] as Json);
  ref.read(authProvider.notifier).setDriverStatus(d.status);
  return d;
});

/// New drivers upload five documents; Fourgo ops reviews them (usually within 24 h) before the first job.
class OnboardingScreen extends ConsumerWidget {
  const OnboardingScreen({super.key});
  static const _docs = {
    'identity': ('National ID card', Icons.badge_outlined),
    'licence': ('Driving licence', Icons.credit_card_outlined),
    'registration': ('Carte grise (registration)', Icons.description_outlined),
    'insurance': ('Insurance certificate', Icons.verified_user_outlined),
    'photos': ('Photos of your van', Icons.local_shipping_outlined),
  };

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final d = ref.watch(onboardingProvider);
    final t = Theme.of(context).textTheme;
    return Scaffold(
      appBar: AppBar(title: const Text('Get verified'), actions: [TextButton(onPressed: () => ref.read(authProvider.notifier).signOut(), child: const Text('Sign out'))]),
      body: d.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (e, _) => Center(child: Text('$e')),
        data: (d) => RefreshIndicator(
          onRefresh: () => ref.refresh(onboardingProvider.future),
          child: ListView(padding: const EdgeInsets.all(20), children: [
            Text(d.status == 'rejected' ? 'Your application wasn\'t approved' : 'Almost there, ${d.firstName}', style: t.headlineSmall),
            const SizedBox(height: 6),
            Text('Upload clear photos of each document. We review them within 24 hours and notify you by SMS.', style: t.bodyMedium),
            const SizedBox(height: 20),
            for (final e in _docs.entries) _DocRow(kind: e.key, label: e.value.$1, icon: e.value.$2, state: d.docs[e.key]),
          ]),
        ),
      ),
    );
  }
}

class _DocRow extends ConsumerStatefulWidget {
  const _DocRow({required this.kind, required this.label, required this.icon, required this.state});
  final String kind, label;
  final IconData icon;
  final DocState? state;
  @override
  ConsumerState<_DocRow> createState() => _DocRowState();
}

class _DocRowState extends ConsumerState<_DocRow> {
  bool _busy = false;
  @override
  Widget build(BuildContext context) {
    final s = widget.state?.status ?? 'todo';
    final (text, color) = switch (s) {
      'approved' => ('Approved', FG.tealInk),
      'review' => ('In review', FG.info),
      'rejected' => ('Upload again: ${widget.state?.reason ?? 'unreadable'}', FG.danger),
      _ => ('Needed', FG.warning),
    };
    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: Card(
        child: ListTile(
          minVerticalPadding: 14,
          leading: Icon(widget.icon),
          title: Text(widget.label),
          subtitle: Text(text, style: TextStyle(color: color, fontWeight: FontWeight.w600)),
          trailing: s == 'approved' || s == 'review'
              ? Icon(s == 'approved' ? Icons.check_circle_rounded : Icons.hourglass_top_rounded, color: color)
              : _busy
                  ? const SizedBox.square(dimension: 24, child: CircularProgressIndicator(strokeWidth: 2))
                  : const Icon(Icons.photo_camera_outlined),
          onTap: s == 'approved' || s == 'review' || _busy ? null : _upload,
        ),
      ),
    );
  }

  Future<void> _upload() async {
    final shot = await ImagePicker().pickImage(source: ImageSource.camera, maxWidth: 1800, maxHeight: 1800, imageQuality: 80);
    if (shot == null) return;
    setState(() => _busy = true);
    try {
      final api = ref.read(apiClientProvider);
      final url = await api.upload(File(shot.path), kind: 'doc');
      await api.post('/api/driver/onboarding', {'doc': widget.kind, 'file': url});
      ref.invalidate(onboardingProvider);
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }
}
