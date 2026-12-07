import 'dart:math';

import 'package:flutter/material.dart';

import '../core/theme.dart';

/// Bars that grow in with a stagger; the last bar (today) is highlighted in orange.
/// Same rules as the web chart kit: series 1 navy, highlight orange, rounded tops, dashed grid.
class EarningsBars extends StatefulWidget {
  const EarningsBars({super.key, required this.values, required this.labels, this.height = 180});
  final List<int> values;
  final List<String> labels;
  final double height;
  @override
  State<EarningsBars> createState() => _EarningsBarsState();
}

class _EarningsBarsState extends State<EarningsBars> with SingleTickerProviderStateMixin {
  late final _c = AnimationController(vsync: this, duration: const Duration(milliseconds: 900))..forward();
  int? _hover;
  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final dark = Theme.of(context).brightness == Brightness.dark;
    return GestureDetector(
      onTapDown: (d) {
        final w = context.size?.width ?? 1;
        setState(() => _hover = (d.localPosition.dx / w * widget.values.length).floor().clamp(0, widget.values.length - 1));
      },
      child: AnimatedBuilder(
        animation: _c,
        builder: (context, _) => CustomPaint(
          size: Size(double.infinity, widget.height),
          painter: _Bars(widget.values, widget.labels, _c.value, _hover, dark ? FG.dText2 : FG.text3, dark ? FG.dBorder : FG.border, dark ? const Color(0xFF8FA3E8) : FG.navy),
        ),
      ),
    );
  }
}

class _Bars extends CustomPainter {
  _Bars(this.v, this.labels, this.t, this.hover, this.tick, this.grid, this.main);
  final List<int> v;
  final List<String> labels;
  final double t;
  final int? hover;
  final Color tick, grid, main;

  @override
  void paint(Canvas c, Size s) {
    if (v.isEmpty) return;
    const bottom = 20.0, top = 22.0;
    final h = s.height - bottom - top;
    final maxV = max(1, v.reduce(max));
    final dash = Paint()
      ..color = grid
      ..strokeWidth = 1;
    for (var g = 0; g <= 2; g++) {
      final y = top + h - h * g / 2;
      for (var x = 0.0; x < s.width; x += 8) {
        c.drawLine(Offset(x, y), Offset(x + 3, y), dash);
      }
    }
    final slot = s.width / v.length;
    final bw = min(22.0, slot * 0.6);
    for (var i = 0; i < v.length; i++) {
      final local = ((t * 1.4) - i * 0.03).clamp(0.0, 1.0);
      final e = Curves.easeOutCubic.transform(local);
      final bh = h * v[i] / maxV * e;
      final x = slot * i + (slot - bw) / 2;
      final today = i == v.length - 1;
      final color = today ? FG.orange : main.withValues(alpha: hover == null || hover == i ? 1 : 0.4);
      c.drawRRect(RRect.fromRectAndCorners(Rect.fromLTWH(x, top + h - bh, bw, bh), topLeft: const Radius.circular(6), topRight: const Radius.circular(6)), Paint()..color = color);
      if (i % 2 == (v.length - 1) % 2) {
        final tp = TextPainter(text: TextSpan(text: labels[i], style: TextStyle(color: tick, fontSize: 11)), textDirection: TextDirection.ltr)..layout();
        tp.paint(c, Offset(x + bw / 2 - tp.width / 2, s.height - 14));
      }
      if (hover == i) {
        final tp = TextPainter(text: TextSpan(text: '${v[i]} DA', style: TextStyle(color: main, fontSize: 12, fontWeight: FontWeight.w700)), textDirection: TextDirection.ltr)..layout();
        tp.paint(c, Offset((x + bw / 2 - tp.width / 2).clamp(0.0, s.width - tp.width), max(0.0, top + h - bh - 18)));
      }
    }
  }

  @override
  bool shouldRepaint(_Bars o) => o.t != t || o.hover != hover || o.v != v;
}

/// Donut with gapped arcs that sweep in. Up to three parts: navy, orange, teal.
class Donut extends StatefulWidget {
  const Donut({super.key, required this.parts, required this.center, this.size = 140});
  final List<(String, int, Color)> parts;
  final String center;
  final double size;
  @override
  State<Donut> createState() => _DonutState();
}

class _DonutState extends State<Donut> with SingleTickerProviderStateMixin {
  late final _c = AnimationController(vsync: this, duration: const Duration(milliseconds: 1000))..forward();
  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AnimatedBuilder(
        animation: _c,
        builder: (context, _) => SizedBox.square(
          dimension: widget.size,
          child: CustomPaint(
            painter: _DonutPainter(widget.parts, Curves.easeOutCubic.transform(_c.value), Theme.of(context).colorScheme.surfaceContainerHigh),
            child: Center(child: Text(widget.center, textAlign: TextAlign.center, style: Theme.of(context).textTheme.titleMedium)),
          ),
        ),
      );
}

class _DonutPainter extends CustomPainter {
  _DonutPainter(this.parts, this.t, this.track);
  final List<(String, int, Color)> parts;
  final double t;
  final Color track;
  @override
  void paint(Canvas c, Size s) {
    const stroke = 18.0;
    final r = Rect.fromLTWH(stroke / 2, stroke / 2, s.width - stroke, s.height - stroke);
    final p = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = stroke;
    c.drawArc(r, 0, 2 * pi, false, p..color = track);
    final total = parts.fold<int>(0, (a, e) => a + e.$2);
    if (total == 0) return;
    var start = -pi / 2;
    const gap = 0.05;
    for (final part in parts) {
      final sweep = 2 * pi * part.$2 / total;
      if (sweep > gap) c.drawArc(r, start + gap / 2, (sweep - gap) * t, false, p..color = part.$3);
      start += sweep;
    }
  }

  @override
  bool shouldRepaint(_DonutPainter o) => o.t != t;
}
