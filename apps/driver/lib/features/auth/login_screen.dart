import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/auth/auth_controller.dart';
import '../../core/theme.dart';
import '../../widgets/common.dart';
import '../../widgets/fourgo_logo.dart';

enum _Step { phone, code, name }

/// Phone number → 6-digit SMS code → (new drivers) full name.
class LoginScreen extends ConsumerStatefulWidget {
  const LoginScreen({super.key});
  @override
  ConsumerState<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends ConsumerState<LoginScreen> {
  final _phone = TextEditingController();
  final _code = TextEditingController();
  final _name = TextEditingController();
  _Step _step = _Step.phone;
  bool _busy = false;

  @override
  void dispose() {
    _phone.dispose();
    _code.dispose();
    _name.dispose();
    super.dispose();
  }

  Future<void> _go() async {
    setState(() => _busy = true);
    final auth = ref.read(authProvider.notifier);
    try {
      switch (_step) {
        case _Step.phone:
          await auth.requestCode(_phone.text);
          setState(() => _step = _Step.code);
        case _Step.code:
        case _Step.name:
          final r = await auth.verify(_phone.text, _code.text, name: _step == _Step.name ? _name.text.trim() : null);
          if (r is NeedsName) setState(() => _step = _Step.name);
      }
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    final (title, sub) = switch (_step) {
      _Step.phone => ('Drive with Fourgo', 'Get paid jobs with the price shown first. Enter your mobile number.'),
      _Step.code => ('Enter the code', 'We sent a 6-digit code by SMS to ${_phone.text}.'),
      _Step.name => ('Your name', 'As it appears on your driving licence.'),
    };
    final valid = switch (_step) {
      _Step.phone => RegExp(r'^0?[567]\d{8}$').hasMatch(_phone.text.replaceAll(RegExp(r'[\s-]'), '')),
      _Step.code => _code.text.length == 6,
      _Step.name => _name.text.trim().length >= 3,
    };
    return Scaffold(
      body: SafeArea(
        child: ListView(padding: const EdgeInsets.fromLTRB(24, 48, 24, 24), children: [
          const Row(children: [FourgoMark(size: 48), SizedBox(width: 12), FourgoWordmark(size: 30)]),
          const SizedBox(height: 40),
          AnimatedSwitcher(
            duration: const Duration(milliseconds: 220),
            child: Column(key: ValueKey(_step), crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(title, style: t.headlineSmall),
              const SizedBox(height: 6),
              Text(sub, style: t.bodyMedium?.copyWith(color: Theme.of(context).colorScheme.onSurfaceVariant)),
              const SizedBox(height: 24),
              switch (_step) {
                _Step.phone => TextField(
                    controller: _phone,
                    autofocus: true,
                    keyboardType: TextInputType.phone,
                    autofillHints: const [AutofillHints.telephoneNumberNational],
                    style: t.titleLarge,
                    decoration: const InputDecoration(prefixText: '+213  ', hintText: '0550 12 34 56'),
                    onChanged: (_) => setState(() {}),
                  ),
                _Step.code => TextField(
                    controller: _code,
                    autofocus: true,
                    keyboardType: TextInputType.number,
                    autofillHints: const [AutofillHints.oneTimeCode],
                    maxLength: 6,
                    textAlign: TextAlign.center,
                    inputFormatters: [FilteringTextInputFormatter.digitsOnly],
                    style: const TextStyle(fontSize: 28, letterSpacing: 12, fontWeight: FontWeight.w700),
                    decoration: const InputDecoration(counterText: ''),
                    onChanged: (v) {
                      setState(() {});
                      if (v.length == 6 && !_busy) _go();
                    },
                  ),
                _Step.name => TextField(
                    controller: _name,
                    autofocus: true,
                    textCapitalization: TextCapitalization.words,
                    autofillHints: const [AutofillHints.name],
                    style: t.titleLarge,
                    onChanged: (_) => setState(() {}),
                  ),
              },
            ]),
          ),
          const SizedBox(height: 24),
          FilledButton(
            onPressed: valid && !_busy ? _go : null,
            child: _busy ? const SizedBox.square(dimension: 22, child: CircularProgressIndicator(strokeWidth: 2.5, color: FG.navy)) : Text(_step == _Step.phone ? 'Send code' : 'Continue'),
          ),
          if (_step == _Step.code)
            TextButton(onPressed: _busy ? null : () => setState(() { _step = _Step.phone; _code.clear(); }), child: const Text('Change number')),
        ]),
      ),
    );
  }
}
