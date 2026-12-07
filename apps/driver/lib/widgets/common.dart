import 'package:flutter/material.dart';

import '../core/api/api_client.dart';
import '../core/api/models.dart';
import '../core/theme.dart';

void showError(BuildContext context, Object e) {
  final msg = e is ApiException ? e.message : 'Something went wrong. Please try again.';
  ScaffoldMessenger.of(context)
    ..hideCurrentSnackBar()
    ..showSnackBar(SnackBar(content: Text(msg)));
}

void showInfo(BuildContext context, String msg) {
  ScaffoldMessenger.of(context)
    ..hideCurrentSnackBar()
    ..showSnackBar(SnackBar(content: Text(msg)));
}

/// Status pill: text always names the state; colour is a second signal, never the only one.
class StatusPill extends StatelessWidget {
  const StatusPill(this.status, {super.key});
  final JobStatus status;
  @override
  Widget build(BuildContext context) {
    final (label, bg, fg) = switch (status) {
      JobStatus.arriving || JobStatus.accepted => ('Heading to pickup', FG.orangeSoft, FG.accentInk),
      JobStatus.arrived => ('At pickup', FG.warningSoft, FG.warning),
      JobStatus.loading => ('Loading', FG.warningSoft, FG.warning),
      JobStatus.inTransit => ('In transit', FG.orangeSoft, FG.accentInk),
      JobStatus.unloading => ('Unloading', FG.warningSoft, FG.warning),
      JobStatus.completed => ('Delivered', FG.tealSoft, FG.tealInk),
      JobStatus.assigned => ('Booked', const Color(0xFFEEF1FA), FG.info),
      JobStatus.cancelled => ('Cancelled', FG.surface2, FG.text2),
      _ => (status.name, FG.surface2, FG.text2),
    };
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(99)),
      child: Row(mainAxisSize: MainAxisSize.min, children: [
        Container(width: 6, height: 6, decoration: BoxDecoration(color: fg, shape: BoxShape.circle)),
        const SizedBox(width: 6),
        Text(label, style: TextStyle(color: fg, fontSize: 12, fontWeight: FontWeight.w600)),
      ]),
    );
  }
}

/// Pickup → drop-off with a dotted connector, as on the web app.
class RouteLines extends StatelessWidget {
  const RouteLines({super.key, required this.from, required this.to, this.fromSub, this.toSub});
  final String from, to;
  final String? fromSub, toSub;
  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    final sub = t.bodySmall?.copyWith(color: Theme.of(context).colorScheme.onSurfaceVariant);
    Widget row(Color dot, String title, String? s) => Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Padding(padding: const EdgeInsets.only(top: 6), child: Container(width: 10, height: 10, decoration: BoxDecoration(color: dot, shape: BoxShape.circle))),
          const SizedBox(width: 12),
          Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(title, style: t.titleMedium, maxLines: 1, overflow: TextOverflow.ellipsis),
            if (s != null) Text(s, style: sub),
          ])),
        ]);
    return Column(children: [
      row(FG.orange, from, fromSub),
      Padding(padding: const EdgeInsets.only(left: 4), child: Align(alignment: Alignment.centerLeft, child: Container(width: 2, height: 14, color: Theme.of(context).colorScheme.outline))),
      row(FG.teal, to, toSub),
    ]);
  }
}

class Section extends StatelessWidget {
  const Section(this.title, {super.key, this.trailing});
  final String title;
  final Widget? trailing;
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.fromLTRB(20, 24, 20, 8),
        child: Row(children: [Expanded(child: Text(title, style: Theme.of(context).textTheme.titleLarge)), ?trailing]),
      );
}
