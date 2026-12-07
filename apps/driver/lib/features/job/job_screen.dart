import 'dart:async';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:image_picker/image_picker.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/api/api_client.dart';
import '../../core/api/models.dart';
import '../../core/config.dart';
import '../../core/format.dart';
import '../../core/live/live_socket.dart';
import '../../core/theme.dart';
import '../../widgets/common.dart';
import '../home/home_controller.dart';

/// One job, kept live: refetched whenever the server publishes job.updated for it.
final jobProvider = FutureProvider.autoDispose.family<Job, String>((ref, id) async {
  final live = ref.read(liveSocketProvider.notifier);
  live.subscribe('job:$id');
  final sub = live.events.listen((e) {
    if (e is JobUpdated && e.jobId == id) ref.invalidateSelf();
  });
  ref.onDispose(() {
    sub.cancel();
    live.unsubscribe('job:$id');
  });
  final r = await ref.read(apiClientProvider).get('/api/jobs/$id');
  return Job.fromJson(r['job'] as Json);
});

class JobScreen extends ConsumerWidget {
  const JobScreen({super.key, required this.jobId});
  final String jobId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final job = ref.watch(jobProvider(jobId));
    return Scaffold(
      appBar: AppBar(
        title: Text(job.value?.code ?? 'Job'),
        actions: [
          IconButton(
            tooltip: 'Emergency',
            icon: const Icon(Icons.sos_rounded, color: FG.danger),
            onPressed: () => _sos(context, ref),
          ),
        ],
      ),
      body: job.when(
        // Keep the previous job on screen while it refreshes (no flashing spinner on each event).
        skipLoadingOnRefresh: true,
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (e, _) => Center(child: Text('$e')),
        data: (j) => _JobBody(job: j),
      ),
    );
  }

  Future<void> _sos(BuildContext context, WidgetRef ref) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: const Text('Send an emergency alert?'),
        content: const Text('Fourgo operations will see your location right away and call you. For immediate danger, call 17 (police) or 14 (civil protection).'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('Cancel')),
          FilledButton(style: FilledButton.styleFrom(backgroundColor: FG.danger, foregroundColor: Colors.white, minimumSize: const Size(120, 48)), onPressed: () => Navigator.pop(c, true), child: const Text('Send alert')),
        ],
      ),
    );
    if (ok != true) return;
    try {
      await ref.read(apiClientProvider).post('/api/driver/action', {'action': 'sos', 'jobId': jobId});
      if (context.mounted) showInfo(context, 'Alert sent. Operations will call you now.');
    } catch (e) {
      if (context.mounted) showError(context, e);
    }
  }
}

class _JobBody extends ConsumerStatefulWidget {
  const _JobBody({required this.job});
  final Job job;
  @override
  ConsumerState<_JobBody> createState() => _JobBodyState();
}

class _JobBodyState extends ConsumerState<_JobBody> {
  bool _busy = false;
  final _photos = <String>[];
  final _pin = TextEditingController();

  @override
  void didUpdateWidget(covariant _JobBody old) {
    super.didUpdateWidget(old);
    if (old.job.status != widget.job.status) {
      _photos.clear(); // a new step needs its own photos
      HapticFeedback.selectionClick();
    }
  }

  @override
  void dispose() {
    _pin.dispose();
    super.dispose();
  }

  Job get j => widget.job;

  Future<void> _run(Future<void> Function() f) async {
    setState(() => _busy = true);
    try {
      await f();
      ref.invalidate(jobProvider(j.id));
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _step(String action, [Map<String, Object?> extra = const {}]) => _run(() async {
        final queued = await ref.read(homeProvider.notifier).step(j.id, action, extra);
        if (queued && mounted) showInfo(context, 'No signal: saved on your phone, it will be sent automatically.');
      });

  Future<void> _takePhoto() async {
    final shot = await ImagePicker().pickImage(source: ImageSource.camera, maxWidth: 1600, maxHeight: 1600, imageQuality: 75);
    if (shot == null) return;
    await _run(() async {
      final url = await ref.read(apiClientProvider).upload(File(shot.path));
      setState(() => _photos.add(url));
    });
  }

  Future<void> _navigate(Stop s) async {
    // Google Maps if installed, else Waze, else the browser.
    final candidates = [
      Uri.parse('google.navigation:q=${s.lat},${s.lng}&mode=d'),
      Uri.parse('https://waze.com/ul?ll=${s.lat},${s.lng}&navigate=yes'),
      Uri.parse('https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lng}&travelmode=driving'),
    ];
    for (final u in candidates) {
      if (await canLaunchUrl(u) && await launchUrl(u, mode: LaunchMode.externalApplication)) return;
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    final cs = Theme.of(context).colorScheme;
    final toPickup = const {JobStatus.accepted, JobStatus.arriving, JobStatus.arrived, JobStatus.loading}.contains(j.status);
    final here = toPickup ? j.pickup : j.dropoff;

    return ListView(padding: const EdgeInsets.fromLTRB(20, 8, 20, 32), children: [
      Row(children: [StatusPill(j.status), const Spacer(), Text(da(j.price.driverNet), style: t.titleLarge?.copyWith(fontFeatures: const [FontFeature.tabularFigures()]))]),
      const SizedBox(height: 16),
      _StepTrack(status: j.status),
      const SizedBox(height: 20),
      Card(
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(toPickup ? 'Pickup' : 'Drop-off', style: t.labelMedium?.copyWith(color: toPickup ? FG.accentInk : FG.tealInk)),
            const SizedBox(height: 4),
            Text(here.label, style: t.titleLarge),
            Text([here.area, here.floorText].whereType<String>().join(' · '), style: t.bodyMedium?.copyWith(color: cs.onSurfaceVariant)),
            if (here.notes?.isNotEmpty == true) ...[
              const SizedBox(height: 8),
              Container(
                padding: const EdgeInsets.all(10),
                decoration: BoxDecoration(color: cs.surfaceContainerLow, borderRadius: BorderRadius.circular(FG.radiusSm)),
                child: Row(children: [const Icon(Icons.sticky_note_2_outlined, size: 18), const SizedBox(width: 8), Expanded(child: Text(here.notes!))]),
              ),
            ],
            const SizedBox(height: 12),
            Row(children: [
              Expanded(child: OutlinedButton.icon(onPressed: () => _navigate(here), icon: const Icon(Icons.navigation_outlined), label: const Text('Navigate'))),
              const SizedBox(width: 8),
              if (j.customer != null)
                IconButton.outlined(
                  tooltip: 'Call ${j.customer!.firstName}',
                  style: IconButton.styleFrom(minimumSize: const Size(FG.tapTarget, FG.tapTarget)),
                  onPressed: () => launchUrl(Uri.parse('tel:${j.customer!.phone}')),
                  icon: const Icon(Icons.call_outlined),
                ),
              const SizedBox(width: 8),
              IconButton.outlined(
                tooltip: 'Chat',
                style: IconButton.styleFrom(minimumSize: const Size(FG.tapTarget, FG.tapTarget)),
                onPressed: () => context.go('/job/${j.id}/chat'),
                icon: const Icon(Icons.chat_bubble_outline),
              ),
            ]),
          ]),
        ),
      ),
      const SizedBox(height: 12),
      Card(
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            if (j.customer != null) Text('${j.customer!.firstName} · ${j.customer!.rating.toStringAsFixed(1)}★', style: t.titleMedium),
            Text('${j.vanSize} van · ${j.helpers} helper${j.helpers == 1 ? '' : 's'} · ${j.cash ? 'collect ${da(j.price.total)} cash' : 'paid by card'}', style: t.bodyMedium),
            const SizedBox(height: 4),
            Text(j.itemsSummary, style: t.bodySmall?.copyWith(color: cs.onSurfaceVariant)),
            for (final x in j.extras)
              Padding(
                padding: const EdgeInsets.only(top: 6),
                child: Text('${x.label}: +${da(x.amount)} · ${x.status == 'pending' ? 'waiting for customer' : x.status}', style: t.bodySmall?.copyWith(color: x.status == 'pending' ? FG.warning : cs.onSurfaceVariant)),
              ),
          ]),
        ),
      ),
      const SizedBox(height: 20),
      ..._actions(context),
    ]);
  }

  List<Widget> _actions(BuildContext context) {
    final t = Theme.of(context).textTheme;
    Widget primary(String label, VoidCallback? onTap, {IconData icon = Icons.check_rounded}) =>
        FilledButton.icon(onPressed: _busy ? null : onTap, icon: _busy ? const SizedBox.square(dimension: 20, child: CircularProgressIndicator(strokeWidth: 2.5, color: FG.navy)) : Icon(icon), label: Text(label));
    Widget photos(String hint) => _PhotoStrip(photos: _photos, hint: hint, busy: _busy, onAdd: _takePhoto);
    final extra = OutlinedButton.icon(onPressed: _busy ? null : () => _requestExtra(context), icon: const Icon(Icons.add_circle_outline), label: const Text('Request a price change'));

    switch (j.status) {
      case JobStatus.accepted || JobStatus.arriving:
        return [
          primary('I\'ve arrived at pickup', () => _step('arrived'), icon: Icons.place_rounded),
          const SizedBox(height: 8),
          TextButton(onPressed: _busy ? null : () => _cancel(context), child: const Text('I can\'t do this job')),
        ];
      case JobStatus.arrived:
        final waited = j.waitingStartedAt == null ? 0 : DateTime.now().difference(DateTime.fromMillisecondsSinceEpoch(j.waitingStartedAt!)).inMinutes;
        return [
          Text('Waiting $waited min · after the free period, waiting is added to the price automatically.', style: t.bodySmall),
          const SizedBox(height: 12),
          photos('Photograph the items before loading (at least 2). They protect you if something is disputed.'),
          const SizedBox(height: 12),
          primary('Start loading', _photos.length >= 2 ? () => _step('start_loading', {'photos': _photos}) : null),
        ];
      case JobStatus.loading:
        return [primary('Loaded · start trip', () => _step('start_trip'), icon: Icons.local_shipping_rounded), const SizedBox(height: 8), extra];
      case JobStatus.inTransit:
        return [primary('I\'ve arrived at drop-off', () => _step('arrived_dropoff'), icon: Icons.flag_rounded), const SizedBox(height: 8), extra];
      case JobStatus.unloading:
        return [
          photos('Photograph the items where you left them (at least 2).'),
          const SizedBox(height: 16),
          Text('Delivery PIN', style: t.labelMedium),
          const SizedBox(height: 6),
          TextField(
            controller: _pin,
            keyboardType: TextInputType.number,
            maxLength: 4,
            textAlign: TextAlign.center,
            style: const TextStyle(fontSize: 28, letterSpacing: 16, fontWeight: FontWeight.w700),
            inputFormatters: [FilteringTextInputFormatter.digitsOnly],
            decoration: const InputDecoration(counterText: '', hintText: '••••'),
            onChanged: (_) => setState(() {}),
          ),
          Text('Ask the customer for the 4-digit code in their app.', style: t.bodySmall),
          if (j.cash) ...[const SizedBox(height: 8), Text('Collect ${da(j.price.total)} in cash before finishing.', style: t.titleMedium?.copyWith(color: FG.accentInk))],
          const SizedBox(height: 16),
          primary(
            'Complete delivery',
            _photos.length >= 2 && _pin.text.length == 4 && !j.hasPendingExtra ? () => _run(() => ref.read(homeProvider.notifier).step(j.id, 'complete', {'pin': _pin.text, 'photos': _photos}).then((_) {})) : null,
            icon: Icons.verified_rounded,
          ),
        ];
      case JobStatus.completed:
        return [_Completed(job: j)];
      default:
        return [Text('This job is ${j.status.name}.', style: t.bodyMedium)];
    }
  }

  Future<void> _requestExtra(BuildContext context) async {
    final label = TextEditingController();
    final amount = TextEditingController();
    final ok = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      builder: (c) => Padding(
        padding: EdgeInsets.fromLTRB(20, 20, 20, MediaQuery.viewInsetsOf(c).bottom + 20),
        child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Text('Request a price change', style: Theme.of(c).textTheme.titleLarge),
          const SizedBox(height: 4),
          const Text('The customer approves it in their app before it\'s added. Explain it to them in person too.'),
          const SizedBox(height: 16),
          TextField(controller: label, decoration: const InputDecoration(labelText: 'What for? (e.g. extra wardrobe)')),
          const SizedBox(height: 12),
          TextField(controller: amount, keyboardType: TextInputType.number, inputFormatters: [FilteringTextInputFormatter.digitsOnly], decoration: const InputDecoration(labelText: 'Amount (DA)', suffixText: 'DA')),
          const SizedBox(height: 16),
          FilledButton(onPressed: () => Navigator.pop(c, true), child: const Text('Send to customer')),
        ]),
      ),
    );
    if (ok == true) {
      await _run(() => ref.read(apiClientProvider).post('/api/driver/action', {'action': 'request_extra', 'jobId': j.id, 'label': label.text, 'amount': int.tryParse(amount.text) ?? 0}).then((_) {}));
    }
  }

  Future<void> _cancel(BuildContext context) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: const Text('Hand this job back?'),
        content: const Text('We\'ll find the customer another driver. Cancelling after accepting lowers your acceptance rate.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('Keep the job')),
          TextButton(onPressed: () => Navigator.pop(c, true), child: const Text('Cancel job', style: TextStyle(color: FG.danger))),
        ],
      ),
    );
    if (ok == true) {
      await _run(() => ref.read(apiClientProvider).post('/api/driver/action', {'action': 'cancel', 'jobId': j.id, 'reason': 'Driver cancelled from app'}).then((_) {}));
      if (context.mounted) context.go('/');
    }
  }
}

class _StepTrack extends StatelessWidget {
  const _StepTrack({required this.status});
  final JobStatus status;
  static const _steps = [JobStatus.arriving, JobStatus.arrived, JobStatus.loading, JobStatus.inTransit, JobStatus.unloading, JobStatus.completed];
  @override
  Widget build(BuildContext context) {
    final i = status == JobStatus.accepted ? 0 : _steps.indexOf(status);
    return Row(children: [
      for (var k = 0; k < _steps.length; k++) ...[
        Expanded(
          child: AnimatedContainer(
            duration: const Duration(milliseconds: 400),
            curve: FG.ease,
            height: 6,
            decoration: BoxDecoration(
              color: k < i ? FG.tealInk : k == i ? FG.orange : Theme.of(context).colorScheme.surfaceContainerHigh,
              borderRadius: BorderRadius.circular(3),
            ),
          ),
        ),
        if (k < _steps.length - 1) const SizedBox(width: 4),
      ],
    ]);
  }
}

class _PhotoStrip extends StatelessWidget {
  const _PhotoStrip({required this.photos, required this.hint, required this.onAdd, required this.busy});
  final List<String> photos;
  final String hint;
  final VoidCallback onAdd;
  final bool busy;
  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Text(hint, style: Theme.of(context).textTheme.bodySmall),
      const SizedBox(height: 8),
      SizedBox(
        height: 84,
        child: ListView(scrollDirection: Axis.horizontal, children: [
          for (final p in photos)
            Padding(
              padding: const EdgeInsets.only(right: 8),
              child: ClipRRect(
                borderRadius: BorderRadius.circular(FG.radiusMd),
                child: Image.network(_abs(p), width: 84, height: 84, fit: BoxFit.cover, errorBuilder: (_, _, _) => Container(width: 84, color: cs.surfaceContainerHigh, child: const Icon(Icons.check))),
              ),
            ),
          if (photos.length < 6)
            InkWell(
              onTap: busy ? null : onAdd,
              borderRadius: BorderRadius.circular(FG.radiusMd),
              child: Container(
                width: 84,
                decoration: BoxDecoration(border: Border.all(color: cs.outline, width: 1.5), borderRadius: BorderRadius.circular(FG.radiusMd)),
                child: busy ? const Center(child: CircularProgressIndicator(strokeWidth: 2)) : const Icon(Icons.photo_camera_outlined, size: 28),
              ),
            ),
        ]),
      ),
    ]);
  }

  static String _abs(String url) => url.startsWith('/') ? '${AppConfig.apiUrl}$url' : url;
}

class _Completed extends ConsumerStatefulWidget {
  const _Completed({required this.job});
  final Job job;
  @override
  ConsumerState<_Completed> createState() => _CompletedState();
}

class _CompletedState extends ConsumerState<_Completed> {
  int _stars = 0;
  bool _sent = false;
  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      const Icon(Icons.check_circle_rounded, size: 72, color: FG.tealInk),
      const SizedBox(height: 8),
      Text('Delivered', textAlign: TextAlign.center, style: t.headlineSmall),
      Text('You earned ${da(widget.job.price.driverNet)}', textAlign: TextAlign.center, style: t.titleMedium?.copyWith(color: FG.tealInk)),
      const SizedBox(height: 20),
      Text('How was the customer?', textAlign: TextAlign.center, style: t.labelMedium),
      Row(mainAxisAlignment: MainAxisAlignment.center, children: [
        for (var s = 1; s <= 5; s++)
          IconButton(
            iconSize: 36,
            onPressed: _sent ? null : () => setState(() => _stars = s),
            icon: Icon(s <= _stars ? Icons.star_rounded : Icons.star_outline_rounded, color: FG.orange),
          ),
      ]),
      const SizedBox(height: 12),
      FilledButton(
        onPressed: () async {
          if (_stars > 0 && !_sent) {
            setState(() => _sent = true);
            unawaited(ref.read(apiClientProvider).post('/api/driver/action', {'action': 'rate_customer', 'jobId': widget.job.id, 'rating': _stars}).catchError((_) => <String, dynamic>{}));
          }
          await ref.read(homeProvider.notifier).refresh();
          if (context.mounted) context.go('/');
        },
        child: const Text('Back to jobs'),
      ),
    ]);
  }
}
