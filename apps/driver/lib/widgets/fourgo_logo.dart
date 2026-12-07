import 'package:flutter/material.dart';

import '../core/theme.dart';

/// The Fourgo mark, drawn from the same geometry as fourgo-mark.svg (64×64 grid):
/// an orange van over a teal return arrow on an Atlas Navy tile.
class FourgoMark extends StatelessWidget {
  const FourgoMark({super.key, this.size = 40});
  final double size;
  @override
  Widget build(BuildContext context) => SizedBox.square(dimension: size, child: CustomPaint(painter: _MarkPainter()));
}

class _MarkPainter extends CustomPainter {
  @override
  void paint(Canvas c, Size s) {
    c.scale(s.width / 64);
    final navy = Paint()..color = FG.navy;
    final orange = Paint()..color = FG.orange;
    final teal = Paint()..color = FG.teal;
    c.drawRRect(RRect.fromLTRBR(0, 0, 64, 64, const Radius.circular(16)), navy);
    c.drawRRect(RRect.fromLTRBR(11, 14, 38, 35, const Radius.circular(3.5)), orange); // cargo box
    final cab = Path()
      ..moveTo(40, 20)
      ..lineTo(47.2, 20)
      ..cubicTo(48.2, 20, 49.1, 20.5, 49.7, 21.35)
      ..lineTo(53.8, 27.45)
      ..cubicTo(54.1, 27.95, 54.3, 28.55, 54.3, 29.15)
      ..lineTo(54.3, 33)
      ..cubicTo(54.3, 34.1, 53.4, 35, 52.3, 35)
      ..lineTo(40, 35)
      ..close();
    c.drawPath(cab, orange);
    c.drawPath(Path()..moveTo(42.5, 23)..lineTo(46.7, 23)..lineTo(50, 28)..lineTo(42.5, 28)..close(), navy); // window
    final ring = Paint()
      ..color = FG.orange
      ..style = PaintingStyle.stroke
      ..strokeWidth = 2.6;
    for (final x in [19.0, 45.0]) {
      c.drawCircle(Offset(x, 36), 4.6, navy);
      c.drawCircle(Offset(x, 36), 4.6, ring);
    }
    final arc = Path()
      ..moveTo(49, 47.5)
      ..cubicTo(41, 51.5, 25, 51.5, 16, 47.8);
    c.drawPath(arc, Paint()
      ..color = FG.teal
      ..style = PaintingStyle.stroke
      ..strokeWidth = 3.6
      ..strokeCap = StrokeCap.round);
    c.drawPath(Path()..moveTo(10.4, 45.6)..lineTo(18.3, 44.2)..lineTo(15.1, 51.9)..close(), teal); // arrow head
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}

/// "fourgo" wordmark: "four" in navy (white on dark), "go" in orange.
class FourgoWordmark extends StatelessWidget {
  const FourgoWordmark({super.key, this.size = 28});
  final double size;
  @override
  Widget build(BuildContext context) {
    final dark = Theme.of(context).brightness == Brightness.dark;
    final style = TextStyle(fontFamily: 'Inter', fontSize: size, fontWeight: FontWeight.w800, letterSpacing: -size * 0.035, height: 1);
    return Text.rich(TextSpan(children: [
      TextSpan(text: 'four', style: style.copyWith(color: dark ? Colors.white : FG.navy)),
      TextSpan(text: 'go', style: style.copyWith(color: FG.orange)),
    ]));
  }
}
