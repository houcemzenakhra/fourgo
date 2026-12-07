import 'package:intl/intl.dart';

final _da = NumberFormat.decimalPattern('fr');

/// 4120 → "4 120 DA" (French grouping, as on Algerian receipts).
String da(num v) => '${_da.format(v.round())} DA';

String km(num v) => v < 10 ? '${v.toStringAsFixed(1)} km' : '${v.round()} km';

String dayTime(int ms) => DateFormat('EEE d MMM · HH:mm').format(DateTime.fromMillisecondsSinceEpoch(ms));

String time(int ms) => DateFormat('HH:mm').format(DateTime.fromMillisecondsSinceEpoch(ms));
