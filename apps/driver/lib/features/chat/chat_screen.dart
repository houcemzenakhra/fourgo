import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/api/api_client.dart';
import '../../core/api/models.dart';
import '../../core/auth/auth_controller.dart';
import '../../core/format.dart';
import '../../core/live/live_socket.dart';
import '../../core/theme.dart';
import '../../widgets/common.dart';

final _messagesProvider = FutureProvider.autoDispose.family<List<ChatMessage>, String>((ref, jobId) async {
  final live = ref.read(liveSocketProvider.notifier);
  live.subscribe('job:$jobId');
  final sub = live.events.listen((e) {
    if (e is JobMessage && e.jobId == jobId) ref.invalidateSelf();
  });
  ref.onDispose(() => sub.cancel());
  final r = await ref.read(apiClientProvider).get('/api/jobs/$jobId/messages');
  return (r['messages'] as List).whereType<Json>().map(ChatMessage.fromJson).toList();
});

class ChatScreen extends ConsumerStatefulWidget {
  const ChatScreen({super.key, required this.jobId});
  final String jobId;
  @override
  ConsumerState<ChatScreen> createState() => _ChatScreenState();
}

class _ChatScreenState extends ConsumerState<ChatScreen> {
  final _text = TextEditingController();
  static const _quick = ['I\'m on my way', 'I\'ve arrived', 'Running 5 minutes late', 'Where should I park?'];

  @override
  void dispose() {
    _text.dispose();
    super.dispose();
  }

  Future<void> _send(String body) async {
    if (body.trim().isEmpty) return;
    _text.clear();
    try {
      await ref.read(apiClientProvider).post('/api/jobs/${widget.jobId}/messages', {'body': body.trim()});
      ref.invalidate(_messagesProvider(widget.jobId));
    } catch (e) {
      if (mounted) showError(context, e);
    }
  }

  @override
  Widget build(BuildContext context) {
    final me = ref.watch(authProvider).userId;
    final msgs = ref.watch(_messagesProvider(widget.jobId));
    return Scaffold(
      appBar: AppBar(title: const Text('Chat with customer')),
      body: Column(children: [
        Expanded(
          child: msgs.when(
            skipLoadingOnRefresh: true,
            loading: () => const Center(child: CircularProgressIndicator()),
            error: (e, _) => Center(child: Text('$e')),
            data: (list) => ListView.builder(
              reverse: true,
              padding: const EdgeInsets.all(16),
              itemCount: list.length,
              itemBuilder: (_, i) {
                final m = list[list.length - 1 - i];
                final mine = m.senderId == me;
                return Align(
                  alignment: mine ? AlignmentDirectional.centerEnd : AlignmentDirectional.centerStart,
                  child: Container(
                    margin: const EdgeInsets.only(bottom: 8),
                    padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                    constraints: const BoxConstraints(maxWidth: 300),
                    decoration: BoxDecoration(color: mine ? FG.navy : Theme.of(context).colorScheme.surfaceContainerHigh, borderRadius: BorderRadius.circular(16)),
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Text(m.body.isEmpty ? '📷 Photo' : m.body, style: TextStyle(color: mine ? Colors.white : null)),
                      Text(time(m.at), style: TextStyle(fontSize: 11, color: mine ? Colors.white70 : Theme.of(context).colorScheme.onSurfaceVariant)),
                    ]),
                  ),
                );
              },
            ),
          ),
        ),
        SizedBox(
          height: 44,
          child: ListView(scrollDirection: Axis.horizontal, padding: const EdgeInsets.symmetric(horizontal: 12), children: [
            for (final q in _quick) Padding(padding: const EdgeInsets.only(right: 8), child: ActionChip(label: Text(q), onPressed: () => _send(q))),
          ]),
        ),
        SafeArea(
          top: false,
          child: Padding(
            padding: const EdgeInsets.fromLTRB(12, 8, 12, 8),
            child: Row(children: [
              Expanded(child: TextField(controller: _text, textInputAction: TextInputAction.send, onSubmitted: _send, decoration: const InputDecoration(hintText: 'Message'))),
              const SizedBox(width: 8),
              IconButton.filled(onPressed: () => unawaited(_send(_text.text)), icon: const Icon(Icons.send_rounded), style: IconButton.styleFrom(backgroundColor: FG.orange, foregroundColor: FG.navy, minimumSize: const Size(52, 52))),
            ]),
          ),
        ),
      ]),
    );
  }
}
