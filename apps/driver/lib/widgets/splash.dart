import 'package:flutter/material.dart';

import 'fourgo_logo.dart';

class Splash extends StatelessWidget {
  const Splash({super.key});
  @override
  Widget build(BuildContext context) => const Scaffold(
        body: Center(child: Column(mainAxisSize: MainAxisSize.min, children: [FourgoMark(size: 72), SizedBox(height: 16), FourgoWordmark()])),
      );
}
