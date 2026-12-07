import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:latlong2/latlong.dart';

import '../../core/api/models.dart';
import '../../core/format.dart';
import '../../core/live/live_socket.dart';
import '../../core/location/location_service.dart';
import '../../core/offline/outbox.dart';
import '../../core/theme.dart';
import '../../widgets/common.dart';
import '../../widgets/countdown_ring.dart';
import '../../widgets/fourgo_logo.dart';
import '../../widgets/swipe_to_accept.dart';
import 'home_controller.dart';

class HomeScreen extends ConsumerWidget {
  const HomeScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final home = ref.watch(homeProvider);
    // New offer: a strong haptic so it's noticed with the phone in a dashboard mount.
    ref.listen(homeProvider.select((s) => s.value?.offer?.id), (prev, next) {
      if (next != null && next != prev) HapticFeedback.vibrate();
    });
    return Scaffold(
      body: home.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (e, _) => _Failed(error: e, onRetry: () => ref.invalidate(homeProvider)),
        data: (s) => _Home(state: s),
      ),
    );
  }
}

class _Failed extends StatelessWidget {
  const _Failed({required this.error, required this.onRetry});
  final Object error;
  final VoidCallback onRetry;
  @override
  Widget build(BuildContext context) => Center(
        child: Padding(
          padding: const EdgeInsets.all(32),
          child: Column(mainAxisSize: MainAxisSize.min, children: [
            const Icon(Icons.wifi_off_rounded, size: 48),
            const SizedBox(height: 12),
            Text('$error', textAlign: TextAlign.center),
            const SizedBox(height: 16),
            FilledButton(onPressed: onRetry, child: const Text('Try again')),
          ]),
        ),
      );
}

class _Home extends ConsumerWidget {
  const _Home({required this.state});
  final DriverState state;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final d = state.driver;
    final pos = ref.watch(locationProvider);
    final me = LatLng(pos?.latitude ?? d.lat, pos?.longitude ?? d.lng);
    final live = ref.watch(liveSocketProvider);
    final queued = ref.watch(outboxProvider).length;

    return Stack(children: [
      Positioned.fill(
        child: FlutterMap(
          options: MapOptions(initialCenter: me, initialZoom: 13.5, interactionOptions: const InteractionOptions(flags: InteractiveFlag.all & ~InteractiveFlag.rotate)),
          children: [
            TileLayer(
              urlTemplate: Theme.of(context).brightness == Brightness.dark
                  ? 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png'
                  : 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png',
              subdomains: const ['a', 'b', 'c', 'd'],
              userAgentPackageName: 'dz.fourgo.driver',
              retinaMode: RetinaMode.isHighDensity(context),
            ),
            MarkerLayer(markers: [
              Marker(point: me, width: 44, height: 44, child: _VanDot(online: d.online)),
              if (state.offer != null)
                Marker(point: LatLng(state.offer!.pickup.lat, state.offer!.pickup.lng), width: 28, height: 28, child: const _Pin(color: FG.orange)),
              if (state.active != null) ...[
                Marker(point: LatLng(state.active!.pickup.lat, state.active!.pickup.lng), width: 28, height: 28, child: const _Pin(color: FG.orange)),
                Marker(point: LatLng(state.active!.dropoff.lat, state.active!.dropoff.lng), width: 28, height: 28, child: const _Pin(color: FG.teal)),
              ],
            ]),
            RichAttributionWidget(attributions: [TextSourceAttribution('© OpenStreetMap · © CARTO')]),
          ],
        ),
      ),
      // Top bar: brand, connection, today's money
      SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(16, 8, 16, 0),
          child: Column(children: [
            Row(children: [
              const FourgoMark(size: 40),
              const SizedBox(width: 10),
              Expanded(
                child: _Glass(
                  child: Row(children: [
                    Expanded(
                      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Text('Today', style: Theme.of(context).textTheme.bodySmall),
                        Text(da(state.todayEarnings), style: Theme.of(context).textTheme.titleMedium?.copyWith(fontFeatures: const [FontFeature.tabularFigures()])),
                      ]),
                    ),
                    Text('${state.todayJobs} jobs', style: Theme.of(context).textTheme.bodySmall),
                    const SizedBox(width: 10),
                    Tooltip(
                      message: live ? 'Live' : 'Reconnecting',
                      child: Icon(live ? Icons.bolt_rounded : Icons.sync_problem_rounded, size: 18, color: live ? FG.tealInk : FG.warning),
                    ),
                  ]),
                ),
              ),
            ]),
            if (queued > 0) ...[
              const SizedBox(height: 8),
              _Glass(child: Row(children: [
                const Icon(Icons.cloud_upload_outlined, size: 18, color: FG.warning),
                const SizedBox(width: 8),
                Expanded(child: Text('$queued step${queued == 1 ? '' : 's'} saved offline · will sync when you have signal', style: Theme.of(context).textTheme.bodySmall)),
              ])),
            ],
            if (d.cashOwed >= state.cashLimit && state.cashLimit > 0) ...[
              const SizedBox(height: 8),
              _Glass(
                color: FG.warningSoft,
                child: Text('You owe ${da(d.cashOwed)} in cash commission. Settle it to receive cash jobs again.', style: const TextStyle(color: FG.warning, fontWeight: FontWeight.w600)),
              ),
            ],
          ]),
        ),
      ),
      // Bottom sheet: offer > active job > online switch + upcoming
      Align(alignment: Alignment.bottomCenter, child: _BottomPanel(state: state)),
    ]);
  }
}

class _BottomPanel extends ConsumerWidget {
  const _BottomPanel({required this.state});
  final DriverState state;
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final child = state.offer != null
        ? _OfferCard(key: ValueKey(state.offer!.id), job: state.offer!, skewMs: state.serverSkewMs)
        : state.active != null
            ? _ActiveCard(job: state.active!)
            : _IdleCard(state: state);
    return AnimatedSwitcher(
      duration: const Duration(milliseconds: 250),
      switchInCurve: FG.ease,
      transitionBuilder: (c, a) => SlideTransition(position: Tween(begin: const Offset(0, 0.25), end: Offset.zero).animate(a), child: FadeTransition(opacity: a, child: c)),
      child: Container(
        key: ValueKey(child.runtimeType),
        width: double.infinity,
        decoration: BoxDecoration(
          color: Theme.of(context).colorScheme.surface,
          borderRadius: const BorderRadius.vertical(top: Radius.circular(FG.radiusSheet)),
          boxShadow: const [BoxShadow(color: Color(0x1A16255C), blurRadius: 30, offset: Offset(0, -6))],
        ),
        padding: const EdgeInsets.fromLTRB(20, 12, 20, 20),
        child: SafeArea(top: false, child: child),
      ),
    );
  }
}

class _IdleCard extends ConsumerStatefulWidget {
  const _IdleCard({required this.state});
  final DriverState state;
  @override
  ConsumerState<_IdleCard> createState() => _IdleCardState();
}

class _IdleCardState extends ConsumerState<_IdleCard> {
  bool _busy = false;
  @override
  Widget build(BuildContext context) {
    final d = widget.state.driver;
    final t = Theme.of(context).textTheme;
    return Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      const _Grabber(),
      Row(children: [
        Expanded(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(d.online ? 'You\'re online' : 'You\'re offline', style: t.headlineSmall),
            Text(d.online ? 'Jobs near you will appear here. Keep the app open.' : 'Go online to receive jobs near you.', style: t.bodyMedium?.copyWith(color: Theme.of(context).colorScheme.onSurfaceVariant)),
          ]),
        ),
        Transform.scale(
          scale: 1.25,
          child: Switch(
            value: d.online,
            activeTrackColor: FG.tealInk,
            onChanged: _busy
                ? null
                : (v) async {
                    setState(() => _busy = true);
                    try {
                      await ref.read(homeProvider.notifier).setOnline(v);
                      HapticFeedback.mediumImpact();
                    } catch (e) {
                      if (context.mounted) showError(context, e);
                    } finally {
                      if (mounted) setState(() => _busy = false);
                    }
                  },
          ),
        ),
      ]),
      if (widget.state.assigned.isNotEmpty) ...[
        const SizedBox(height: 16),
        Text('Booked for you', style: t.labelMedium?.copyWith(color: Theme.of(context).colorScheme.onSurfaceVariant)),
        const SizedBox(height: 8),
        for (final j in widget.state.assigned.take(3))
          Padding(
            padding: const EdgeInsets.only(bottom: 8),
            child: _JobTile(
              job: j,
              trailing: FilledButton(
                style: FilledButton.styleFrom(minimumSize: const Size(96, 44)),
                onPressed: () async {
                  try {
                    await ref.read(homeProvider.notifier).startAssigned(j.id);
                    if (context.mounted) context.go('/job/${j.id}');
                  } catch (e) {
                    if (context.mounted) showError(context, e);
                  }
                },
                child: const Text('Start'),
              ),
            ),
          ),
      ],
    ]);
  }
}

class _OfferCard extends ConsumerStatefulWidget {
  const _OfferCard({super.key, required this.job, required this.skewMs});
  final Job job;
  final int skewMs;
  @override
  ConsumerState<_OfferCard> createState() => _OfferCardState();
}

class _OfferCardState extends ConsumerState<_OfferCard> {
  bool _busy = false;

  @override
  Widget build(BuildContext context) {
    final j = widget.job;
    final t = Theme.of(context).textTheme;
    final expires = DateTime.fromMillisecondsSinceEpoch((j.expiresAt ?? 0) - widget.skewMs);
    return Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      const _Grabber(),
      Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Expanded(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text('New job', style: t.labelMedium?.copyWith(color: FG.accentInk)),
            Text(da(j.price.driverNet), style: t.displaySmall),
            Text('You earn${j.cash ? ' · customer pays cash' : ' · paid by card'}', style: t.bodySmall),
          ]),
        ),
        CountdownRing(expiresAt: expires, totalMs: 20000, onExpired: () => ref.read(homeProvider.notifier).refresh()),
      ]),
      const SizedBox(height: 16),
      RouteLines(
        from: j.pickup.label,
        fromSub: '${km(j.pickupKm ?? 0)} away · ${j.pickup.floorText}',
        to: j.dropoff.label,
        toSub: '${km(j.price.distanceKm)} trip · ~${j.price.durationMin} min · ${j.dropoff.floorText}',
      ),
      const SizedBox(height: 12),
      Wrap(spacing: 8, runSpacing: 8, children: [
        _Chip(Icons.local_shipping_outlined, '${j.vanSize} van'),
        if (j.helpers > 0) _Chip(Icons.people_outline, '${j.helpers} helper${j.helpers > 1 ? 's' : ''}'),
        _Chip(Icons.inventory_2_outlined, j.itemsSummary),
      ]),
      const SizedBox(height: 20),
      SwipeToAccept(
        label: 'Swipe to accept',
        busy: _busy,
        onAccept: () async {
          setState(() => _busy = true);
          try {
            final id = await ref.read(homeProvider.notifier).accept(j.id);
            if (context.mounted) context.go('/job/$id');
          } catch (e) {
            if (context.mounted) showError(context, e);
          } finally {
            if (mounted) setState(() => _busy = false);
          }
        },
      ),
      TextButton(
        onPressed: _busy ? null : () => ref.read(homeProvider.notifier).decline(j.id).catchError((Object e) { if (context.mounted) showError(context, e); }),
        child: const Text('Decline'),
      ),
    ]);
  }
}

class _ActiveCard extends StatelessWidget {
  const _ActiveCard({required this.job});
  final Job job;
  @override
  Widget build(BuildContext context) {
    final toPickup = job.status == JobStatus.arriving || job.status == JobStatus.accepted || job.status == JobStatus.arrived;
    return Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      const _Grabber(),
      Row(children: [StatusPill(job.status), const Spacer(), Text(job.code, style: Theme.of(context).textTheme.bodySmall)]),
      const SizedBox(height: 12),
      RouteLines(from: job.pickup.label, fromSub: job.pickup.floorText, to: job.dropoff.label, toSub: job.dropoff.floorText),
      const SizedBox(height: 16),
      FilledButton.icon(
        onPressed: () => context.go('/job/${job.id}'),
        icon: const Icon(Icons.arrow_forward_rounded),
        label: Text(toPickup ? 'Open job · pickup' : 'Open job · drop-off'),
      ),
    ]);
  }
}

class _JobTile extends StatelessWidget {
  const _JobTile({required this.job, this.trailing});
  final Job job;
  final Widget? trailing;
  @override
  Widget build(BuildContext context) => Card(
        child: Padding(
          padding: const EdgeInsets.all(12),
          child: Row(children: [
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text('${job.pickup.label} → ${job.dropoff.label}', style: Theme.of(context).textTheme.titleMedium, maxLines: 1, overflow: TextOverflow.ellipsis),
                Text('${job.scheduledAt != null ? dayTime(job.scheduledAt!) : 'Flexible'} · ${da(job.price.driverNet)}', style: Theme.of(context).textTheme.bodySmall),
              ]),
            ),
            ?trailing,
          ]),
        ),
      );
}

class _Chip extends StatelessWidget {
  const _Chip(this.icon, this.label);
  final IconData icon;
  final String label;
  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
        decoration: BoxDecoration(color: Theme.of(context).colorScheme.surfaceContainerLow, borderRadius: BorderRadius.circular(99)),
        child: Row(mainAxisSize: MainAxisSize.min, children: [
          Icon(icon, size: 16),
          const SizedBox(width: 6),
          ConstrainedBox(constraints: const BoxConstraints(maxWidth: 220), child: Text(label, overflow: TextOverflow.ellipsis, style: Theme.of(context).textTheme.bodySmall)),
        ]),
      );
}

class _Glass extends StatelessWidget {
  const _Glass({required this.child, this.color});
  final Widget child;
  final Color? color;
  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
        decoration: BoxDecoration(
          color: color ?? Theme.of(context).colorScheme.surface.withValues(alpha: 0.94),
          borderRadius: BorderRadius.circular(FG.radiusLg),
          boxShadow: const [BoxShadow(color: Color(0x1416255C), blurRadius: 14, offset: Offset(0, 4))],
        ),
        child: child,
      );
}

class _Grabber extends StatelessWidget {
  const _Grabber();
  @override
  Widget build(BuildContext context) => Center(
        child: Container(
          width: 40, height: 4, margin: const EdgeInsets.only(bottom: 14),
          decoration: BoxDecoration(color: Theme.of(context).colorScheme.outline, borderRadius: BorderRadius.circular(2)),
        ),
      );
}

class _VanDot extends StatelessWidget {
  const _VanDot({required this.online});
  final bool online;
  @override
  Widget build(BuildContext context) => Container(
        decoration: BoxDecoration(
          color: online ? FG.tealInk : FG.text2,
          shape: BoxShape.circle,
          border: Border.all(color: Colors.white, width: 3),
          boxShadow: const [BoxShadow(color: Color(0x3316255C), blurRadius: 10)],
        ),
        child: const Icon(Icons.local_shipping_rounded, color: Colors.white, size: 20),
      );
}

class _Pin extends StatelessWidget {
  const _Pin({required this.color});
  final Color color;
  @override
  Widget build(BuildContext context) => Container(
        decoration: BoxDecoration(color: color, shape: BoxShape.circle, border: Border.all(color: Colors.white, width: 3)),
      );
}
