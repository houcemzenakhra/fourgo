import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../core/theme.dart';

/// A deliberate gesture for accepting a job: a tap in a bumpy van is too easy to make by accident.
/// Drag the knob past 85 % to confirm. Haptic tick on confirm; springs back otherwise.
class SwipeToAccept extends StatefulWidget {
  const SwipeToAccept({super.key, required this.label, required this.onAccept, this.busy = false});
  final String label;
  final Future<void> Function() onAccept;
  final bool busy;
  @override
  State<SwipeToAccept> createState() => _SwipeToAcceptState();
}

class _SwipeToAcceptState extends State<SwipeToAccept> with SingleTickerProviderStateMixin {
  double _x = 0;
  double _from = 0;
  late final AnimationController _back = AnimationController(vsync: this, duration: const Duration(milliseconds: 260))
    ..addListener(() => setState(() => _x = _from * (1 - FG.ease.transform(_back.value))));

  @override
  void dispose() {
    _back.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    const h = 64.0;
    return LayoutBuilder(builder: (context, c) {
      final max = c.maxWidth - h;
      final t = max <= 0 ? 0.0 : (_x / max).clamp(0.0, 1.0);
      return Semantics(
        button: true,
        label: widget.label,
        onTap: widget.busy ? null : () => widget.onAccept(),
        child: Container(
          height: h,
          decoration: BoxDecoration(color: Color.lerp(FG.navy, FG.tealInk, t), borderRadius: BorderRadius.circular(h / 2)),
          child: Stack(children: [
            Center(
              child: Opacity(
                opacity: 1 - t,
                child: Text(widget.busy ? 'Accepting…' : widget.label, style: const TextStyle(color: Colors.white, fontSize: 17, fontWeight: FontWeight.w700)),
              ),
            ),
            Positioned(
              left: _x,
              child: GestureDetector(
                onHorizontalDragUpdate: widget.busy ? null : (d) => setState(() => _x = (_x + d.delta.dx).clamp(0.0, max)),
                onHorizontalDragEnd: widget.busy
                    ? null
                    : (_) async {
                        if (t > 0.85) {
                          HapticFeedback.heavyImpact();
                          setState(() => _x = max);
                          await widget.onAccept();
                          if (mounted) setState(() => _x = 0);
                        } else {
                          _from = _x;
                          _back.forward(from: 0);
                        }
                      },
                child: Container(
                  width: h, height: h,
                  padding: const EdgeInsets.all(6),
                  child: DecoratedBox(
                    decoration: const BoxDecoration(color: FG.orange, shape: BoxShape.circle),
                    child: widget.busy
                        ? const Padding(padding: EdgeInsets.all(14), child: CircularProgressIndicator(strokeWidth: 2.5, color: FG.navy))
                        : const Icon(Icons.arrow_forward_rounded, color: FG.navy, size: 28),
                  ),
                ),
              ),
            ),
          ]),
        ),
      );
    });
  }
}
