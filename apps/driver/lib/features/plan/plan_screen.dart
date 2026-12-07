import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/api/api_client.dart';
import '../../core/api/models.dart';
import '../../core/format.dart';
import '../../core/theme.dart';
import '../../widgets/common.dart';
import '../home/home_controller.dart';

/// Route chaining: loads that string together into a loop ending near home, so the van never drives back empty.
/// Example: Annaba → Algiers (merchandise), Algiers → Oran (furniture), Oran → Annaba (boxes).
final chainsProvider = FutureProvider.autoDispose<List<ChainPlan>>((ref) async {
  final r = await ref.read(apiClientProvider).get('/api/driver/chains', {'days': 7});
  return (r['plans'] as List).whereType<Json>().map(ChainPlan.fromJson).toList();
});

class PlanScreen extends ConsumerWidget {
  const PlanScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final plans = ref.watch(chainsProvider);
    return Scaffold(
      appBar: AppBar(title: const Text('Plan my week')),
      body: plans.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (e, _) => Center(child: Text('$e')),
        data: (list) => RefreshIndicator(
          onRefresh: () => ref.refresh(chainsProvider.future),
          child: list.isEmpty
              ? ListView(children: const [
                  SizedBox(height: 120),
                  Center(child: Padding(padding: EdgeInsets.all(32), child: Text('No chains right now. New flexible jobs are posted every day; check back tonight.', textAlign: TextAlign.center))),
                ])
              : ListView.separated(
                  padding: const EdgeInsets.all(20),
                  itemCount: list.length,
                  separatorBuilder: (_, _) => const SizedBox(height: 12),
                  itemBuilder: (_, i) => _ChainCard(plan: list[i], best: i == 0),
                ),
        ),
      ),
    );
  }
}

class _ChainCard extends ConsumerStatefulWidget {
  const _ChainCard({required this.plan, required this.best});
  final ChainPlan plan;
  final bool best;
  @override
  ConsumerState<_ChainCard> createState() => _ChainCardState();
}

class _ChainCardState extends ConsumerState<_ChainCard> {
  bool _busy = false;
  @override
  Widget build(BuildContext context) {
    final p = widget.plan;
    final t = Theme.of(context).textTheme;
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            Expanded(child: Text(p.cities.join(' → '), style: t.titleMedium)),
            if (widget.best)
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                decoration: BoxDecoration(color: FG.tealSoft, borderRadius: BorderRadius.circular(99)),
                child: const Text('Best', style: TextStyle(color: FG.tealInk, fontWeight: FontWeight.w700, fontSize: 12)),
              ),
          ]),
          const SizedBox(height: 8),
          Text(da(p.earnings), style: t.displaySmall),
          Text('+${da(p.vsEmptyReturn)} vs driving home empty · ${km(p.totalKm)} · ${(p.emptyShare * 100).round()}% empty', style: t.bodySmall?.copyWith(color: FG.tealInk, fontWeight: FontWeight.w600)),
          const SizedBox(height: 12),
          for (final leg in p.legs)
            Padding(
              padding: const EdgeInsets.only(bottom: 6),
              child: Row(children: [
                const Icon(Icons.subdirectory_arrow_right_rounded, size: 18, color: FG.orange),
                const SizedBox(width: 6),
                Expanded(child: Text('${leg.from} → ${leg.to} · ${dayTime(leg.departAt)}', style: t.bodyMedium)),
                Text(da(leg.net), style: const TextStyle(fontWeight: FontWeight.w600)),
              ]),
            ),
          const SizedBox(height: 12),
          FilledButton(
            onPressed: _busy
                ? null
                : () async {
                    setState(() => _busy = true);
                    try {
                      await ref.read(apiClientProvider).post('/api/driver/chains', {'jobIds': p.legs.map((l) => l.jobId).toList()});
                      ref.invalidate(chainsProvider);
                      await ref.read(homeProvider.notifier).refresh();
                      if (context.mounted) showInfo(context, 'Booked ${p.legs.length} jobs. They\'re on your Drive tab.');
                    } catch (e) {
                      if (context.mounted) showError(context, e);
                      ref.invalidate(chainsProvider);
                    } finally {
                      if (mounted) setState(() => _busy = false);
                    }
                  },
            child: Text(_busy ? 'Booking…' : 'Take all ${p.legs.length} jobs'),
          ),
        ]),
      ),
    );
  }
}
