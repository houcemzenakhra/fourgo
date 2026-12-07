import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';

import '../../core/api/api_client.dart';
import '../../core/api/models.dart';
import '../../core/format.dart';
import '../../core/theme.dart';
import '../../widgets/charts.dart';
import '../../widgets/common.dart';

final earningsProvider = FutureProvider.autoDispose<Earnings>((ref) async => Earnings.fromJson(await ref.read(apiClientProvider).get('/api/driver/earnings')));

class EarningsScreen extends ConsumerWidget {
  const EarningsScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final e = ref.watch(earningsProvider);
    return Scaffold(
      appBar: AppBar(title: const Text('Earnings')),
      body: e.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (err, _) => Center(child: Text('$err')),
        data: (e) => RefreshIndicator(
          onRefresh: () => ref.refresh(earningsProvider.future),
          child: ListView(padding: const EdgeInsets.only(bottom: 32), children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 8, 20, 0),
              child: Container(
                padding: const EdgeInsets.all(20),
                decoration: BoxDecoration(
                  gradient: const LinearGradient(colors: [FG.tealInk, Color(0xFF0A5F56)], begin: Alignment.topLeft, end: Alignment.bottomRight),
                  borderRadius: BorderRadius.circular(FG.radiusLg),
                ),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  const Text('Balance to cash out', style: TextStyle(color: Colors.white70, fontWeight: FontWeight.w600)),
                  Text(da(e.balance), style: Theme.of(context).textTheme.displaySmall?.copyWith(color: Colors.white)),
                  if (e.cashOwed > 0) Text('You owe ${da(e.cashOwed)} cash commission', style: const TextStyle(color: Colors.white)),
                  const SizedBox(height: 16),
                  Row(children: [
                    Expanded(
                      child: FilledButton(
                        style: FilledButton.styleFrom(backgroundColor: Colors.white, foregroundColor: FG.tealInk, minimumSize: const Size.fromHeight(48)),
                        onPressed: e.balance < 1000 ? null : () => _post(context, ref, {'action': 'instant_payout'}, 'Payout on its way to your CCP account.'),
                        child: const Text('Cash out now'),
                      ),
                    ),
                    if (e.cashOwed > 0 && e.balance > 0) ...[
                      const SizedBox(width: 8),
                      Expanded(
                        child: OutlinedButton(
                          style: OutlinedButton.styleFrom(foregroundColor: Colors.white, side: const BorderSide(color: Colors.white54), minimumSize: const Size.fromHeight(48)),
                          onPressed: () => _post(context, ref, {'action': 'settle_cash'}, 'Cash commission settled from your balance.'),
                          child: const Text('Settle cash'),
                        ),
                      ),
                    ],
                  ]),
                ]),
              ),
            ),
            const Section('Last 14 days'),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 20),
              child: EarningsBars(values: e.days.map((d) => d.earnings).toList(), labels: e.days.map((d) => DateFormat('d').format(d.date)).toList()),
            ),
            const Section('How you were paid'),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 20),
              child: Row(children: [
                Donut(
                  parts: [('Cash', e.byPayment['cash'] ?? 0, FG.navy), ('Card', e.byPayment['card'] ?? 0, FG.orange), ('Wallet', e.byPayment['wallet'] ?? 0, FG.teal)],
                  center: da(e.byPayment.values.fold(0, (a, b) => a + b)),
                ),
                const SizedBox(width: 20),
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    for (final (label, color) in [('Cash', FG.navy), ('Card', FG.orange), ('Wallet', FG.teal)])
                      Padding(
                        padding: const EdgeInsets.symmetric(vertical: 4),
                        child: Row(children: [
                          Container(width: 10, height: 10, decoration: BoxDecoration(color: color, shape: BoxShape.circle)),
                          const SizedBox(width: 8),
                          Text(label),
                          const Spacer(),
                          Text(da(e.byPayment[label.toLowerCase()] ?? 0), style: const TextStyle(fontWeight: FontWeight.w600, fontFeatures: [FontFeature.tabularFigures()])),
                        ]),
                      ),
                  ]),
                ),
              ]),
            ),
            const Section('Your standing'),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 20),
              child: Row(children: [
                _Stat('Rating', '${e.rating.toStringAsFixed(2)}★'),
                const SizedBox(width: 8),
                _Stat('Acceptance', '${(e.acceptance * 100).round()}%'),
                const SizedBox(width: 8),
                _Stat('Completion', '${(e.completion * 100).round()}%'),
              ]),
            ),
          ]),
        ),
      ),
    );
  }

  Future<void> _post(BuildContext context, WidgetRef ref, Map<String, Object?> body, String ok) async {
    try {
      await ref.read(apiClientProvider).post('/api/driver/action', body);
      ref.invalidate(earningsProvider);
      if (context.mounted) showInfo(context, ok);
    } catch (e) {
      if (context.mounted) showError(context, e);
    }
  }
}

class _Stat extends StatelessWidget {
  const _Stat(this.label, this.value);
  final String label, value;
  @override
  Widget build(BuildContext context) => Expanded(
        child: Card(
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(label, style: Theme.of(context).textTheme.bodySmall),
              Text(value, style: Theme.of(context).textTheme.titleLarge),
            ]),
          ),
        ),
      );
}
