import 'dart:math';

import 'package:flutter/material.dart';

import '../core/theme.dart';

/// Seconds left on an offer, as a ring that drains. Turns orange in the last 5 s.
class CountdownRing extends StatefulWidget {
  const CountdownRing({super.key, required this.expiresAt, required this.totalMs, this.size = 56, this.onExpired});
  final DateTime expiresAt;
  final int totalMs;
  final double size;
  final VoidCallback? onExpired;
  @override
  State<CountdownRing> createState() => _CountdownRingState();
}

class _CountdownRingState extends State<CountdownRing> with SingleTickerProviderStateMixin {
  late final AnimationController _tick = AnimationController(vsync: this, duration: const Duration(seconds: 1))..repeat();
  bool _fired = false;

  @override
  void dispose() {
    _tick.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AnimatedBuilder(
      animation: _tick,
      builder: (context, _) {
        final left = widget.expiresAt.difference(DateTime.now()).inMilliseconds.clamp(0, widget.totalMs);
        if (left == 0 && !_fired) {
          _fired = true;
          WidgetsBinding.instance.addPostFrameCallback((_) => widget.onExpired?.call());
        }
        final frac = left / widget.totalMs;
        final urgent = left < 5000;
        return SizedBox.square(
          dimension: widget.size,
          child: CustomPaint(
            painter: _Ring(frac, urgent ? FG.orange : FG.teal, Theme.of(context).colorScheme.surfaceContainerHigh),
            child: Center(
              child: Text('${(left / 1000).ceil()}', style: TextStyle(fontSize: widget.size * 0.36, fontWeight: FontWeight.w700, fontFeatures: const [FontFeature.tabularFigures()])),
            ),
          ),
        );
      },
    );
  }
}

class _Ring extends CustomPainter {
  _Ring(this.frac, this.color, this.track);
  final double frac;
  final Color color, track;
  @override
  void paint(Canvas c, Size s) {
    final r = Rect.fromLTWH(3, 3, s.width - 6, s.height - 6);
    final p = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 5
      ..strokeCap = StrokeCap.round;
    c.drawArc(r, 0, 2 * pi, false, p..color = track);
    c.drawArc(r, -pi / 2, 2 * pi * frac, false, p..color = color);
  }

  @override
  bool shouldRepaint(_Ring o) => o.frac != frac || o.color != color;
}
