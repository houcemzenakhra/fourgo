// Hand-written models mirroring packages/core (contract.ts, types.ts) on the server.
// Parsing is tolerant: unknown fields are ignored and missing optional fields get safe defaults,
// so a newer server never crashes an older app.

typedef Json = Map<String, dynamic>;

T? _opt<T>(Object? v, T Function(Json) f) => v is Map<String, dynamic> ? f(v) : null;
List<T> _list<T>(Object? v, T Function(Json) f) => v is List ? v.whereType<Map<String, dynamic>>().map(f).toList() : <T>[];
int _int(Object? v) => v is num ? v.round() : int.tryParse('$v') ?? 0;
double _dbl(Object? v) => v is num ? v.toDouble() : double.tryParse('$v') ?? 0;
String _str(Object? v) => v?.toString() ?? '';

enum JobStatus {
  open, scheduled, assigned, searching, noDriver, accepted, arriving, arrived, loading, inTransit, unloading, completed, cancelled, unknown;

  static JobStatus parse(String s) => switch (s) {
        'open' => open,
        'scheduled' => scheduled,
        'assigned' => assigned,
        'searching' => searching,
        'no_driver' => noDriver,
        'accepted' => accepted,
        'arriving' => arriving,
        'arrived' => arrived,
        'loading' => loading,
        'in_transit' => inTransit,
        'unloading' => unloading,
        'completed' => completed,
        'cancelled' => cancelled,
        _ => unknown,
      };

  bool get isActive => const {accepted, arriving, arrived, loading, inTransit, unloading}.contains(this);
}

class Stop {
  const Stop({required this.lat, required this.lng, required this.label, this.area, this.floor = 0, this.lift = false, this.notes});
  final double lat, lng;
  final String label;
  final String? area, notes;
  final int floor;
  final bool lift;

  factory Stop.fromJson(Json j) => Stop(
        lat: _dbl(j['lat']), lng: _dbl(j['lng']), label: _str(j['label']), area: j['area'] as String?,
        floor: _int(j['floor']), lift: j['lift'] == true, notes: j['notes'] as String?,
      );

  String get floorText => floor == 0 ? 'Ground floor' : 'Floor $floor${lift ? ' · lift' : ' · no lift'}';
}

class Price {
  const Price({required this.total, required this.driverNet, required this.distanceKm, required this.durationMin, required this.extras});
  final int total, driverNet, durationMin, extras;
  final double distanceKm;
  factory Price.fromJson(Json j) => Price(
        total: _int(j['total']), driverNet: _int(j['driverNet']), distanceKm: _dbl(j['distanceKm']),
        durationMin: _int(j['durationMin']), extras: _int(j['extras']),
      );
}

class Extra {
  const Extra({required this.id, required this.label, required this.amount, required this.status});
  final String id, label, status;
  final int amount;
  factory Extra.fromJson(Json j) => Extra(id: _str(j['id']), label: _str(j['label']), amount: _int(j['amount']), status: _str(j['status']));
}

class ItemLine {
  const ItemLine({required this.label, required this.qty});
  final String label;
  final int qty;
  factory ItemLine.fromJson(Json j) => ItemLine(label: _str(j['label']), qty: _int(j['qty']));
}

class Customer {
  const Customer({required this.name, required this.phone, required this.rating});
  final String name, phone;
  final double rating;
  factory Customer.fromJson(Json j) => Customer(name: _str(j['name']), phone: _str(j['phone']), rating: _dbl(j['rating']));
  String get firstName => name.split(' ').first;
}

class Job {
  const Job({
    required this.id, required this.code, required this.status, required this.mode, required this.vanSize, required this.helpers,
    required this.category, required this.items, required this.pickup, required this.dropoff, required this.stops, required this.price,
    required this.payment, required this.extras, this.scheduledAt, this.windowStart, this.windowEnd, this.customer, this.expiresAt,
    this.pickupKm, this.deadheadKm, this.waitingStartedAt, this.proofPickup = const [], this.proofDropoff = const [],
  });

  final String id, code, mode, vanSize, category, payment;
  final JobStatus status;
  final int helpers;
  final List<ItemLine> items;
  final Stop pickup, dropoff;
  final List<Stop> stops;
  final Price price;
  final List<Extra> extras;
  final int? scheduledAt, windowStart, windowEnd, expiresAt, waitingStartedAt;
  final Customer? customer;
  final double? pickupKm, deadheadKm;
  final List<String> proofPickup, proofDropoff;

  factory Job.fromJson(Json j) => Job(
        id: _str(j['id']), code: _str(j['code']), status: JobStatus.parse(_str(j['status'])), mode: _str(j['mode']),
        vanSize: _str(j['vanSize']), helpers: _int(j['helpers']), category: _str(j['category']),
        items: _list(j['items'], ItemLine.fromJson), pickup: Stop.fromJson(j['pickup'] as Json), dropoff: Stop.fromJson(j['dropoff'] as Json),
        stops: _list(j['stops'], Stop.fromJson), price: Price.fromJson(j['price'] as Json), payment: _str(j['payment']),
        extras: _list(j['extras'], Extra.fromJson), scheduledAt: j['scheduledAt'] as int?, windowStart: j['windowStart'] as int?,
        windowEnd: j['windowEnd'] as int?, customer: _opt(j['customer'], Customer.fromJson), expiresAt: j['expiresAt'] as int?,
        pickupKm: (j['pickupKm'] as num?)?.toDouble(), deadheadKm: (j['deadheadKm'] as num?)?.toDouble(),
        waitingStartedAt: j['waitingStartedAt'] as int?,
        proofPickup: ((j['proof'] as Json?)?['pickup'] as List?)?.cast<String>() ?? const [],
        proofDropoff: ((j['proof'] as Json?)?['dropoff'] as List?)?.cast<String>() ?? const [],
      );

  bool get cash => payment == 'cash';
  bool get hasPendingExtra => extras.any((e) => e.status == 'pending');
  String get itemsSummary => items.isEmpty ? category : items.take(3).map((i) => '${i.qty}× ${i.label}').join(', ');
}

class DocState {
  const DocState({required this.status, this.reason});
  final String status;
  final String? reason;
  factory DocState.fromJson(Json j) => DocState(status: _str(j['status']), reason: j['reason'] as String?);
}

class Driver {
  const Driver({
    required this.userId, required this.name, required this.status, required this.vanSize, required this.vanModel, required this.plate,
    required this.online, required this.lat, required this.lng, required this.rating, required this.jobsDone, required this.acceptance,
    required this.cashOwed, required this.balance, required this.docs,
  });
  final String userId, name, status, vanSize, vanModel, plate;
  final bool online;
  final double lat, lng, rating, acceptance;
  final int jobsDone, cashOwed, balance;
  final Map<String, DocState> docs;

  factory Driver.fromJson(Json j) => Driver(
        userId: _str(j['userId']), name: _str(j['name']), status: _str(j['status']), vanSize: _str(j['vanSize']),
        vanModel: _str(j['vanModel']), plate: _str(j['plate']), online: j['online'] == true, lat: _dbl(j['lat']), lng: _dbl(j['lng']),
        rating: _dbl(j['rating']), jobsDone: _int(j['jobsDone']), acceptance: _dbl(j['acceptance']), cashOwed: _int(j['cashOwed']),
        balance: _int(j['balance']),
        docs: (j['docs'] as Json? ?? const {}).map((k, v) => MapEntry(k, DocState.fromJson(v as Json))),
      );

  bool get approved => status == 'approved';
  String get firstName => name.split(' ').first;
}

class DriverState {
  const DriverState({
    required this.driver, required this.offer, required this.active, required this.assigned, required this.todayJobs,
    required this.todayEarnings, required this.returnLoads, required this.cashLimit, required this.freeWaitMin, required this.serverSkewMs,
  });
  final Driver driver;
  final Job? offer, active;
  final List<Job> assigned, returnLoads;
  final int todayJobs, todayEarnings, cashLimit, freeWaitMin;

  /// server clock − device clock, so countdowns are right even when the phone's clock is off.
  final int serverSkewMs;

  factory DriverState.fromJson(Json j) {
    Job? withExtras(Object? v) => v is Json ? Job.fromJson(v) : null;
    return DriverState(
      driver: Driver.fromJson(j['driver'] as Json),
      offer: withExtras(j['offer']),
      active: withExtras(j['active']),
      assigned: _list(j['assigned'], Job.fromJson),
      todayJobs: _int((j['today'] as Json?)?['jobs']),
      todayEarnings: _int((j['today'] as Json?)?['earnings']),
      returnLoads: _list(j['returnLoads'], Job.fromJson),
      cashLimit: _int(j['cashLimit']),
      freeWaitMin: _int(j['freeWaitMin']),
      serverSkewMs: _int(j['serverTime']) - DateTime.now().millisecondsSinceEpoch,
    );
  }
}

class EarningsDay {
  const EarningsDay(this.date, this.earnings, this.jobs);
  final DateTime date;
  final int earnings, jobs;
}

class Earnings {
  const Earnings({required this.days, required this.balance, required this.cashOwed, required this.rating, required this.acceptance, required this.completion, required this.byPayment});
  final List<EarningsDay> days;
  final int balance, cashOwed;
  final double rating, acceptance, completion;
  final Map<String, int> byPayment;

  factory Earnings.fromJson(Json j) {
    final stats = j['stats'] as Json? ?? const {};
    final byPayment = <String, int>{'cash': 0, 'card': 0, 'wallet': 0};
    for (final r in (j['jobs'] as List? ?? const []).whereType<Json>()) {
      final p = _str(r['payment']);
      byPayment[p] = (byPayment[p] ?? 0) + _int(r['net']) + _int(r['tip']);
    }
    return Earnings(
      days: (j['days'] as List? ?? const []).whereType<Json>().map((d) => EarningsDay(DateTime.parse(_str(d['date'])), _int(d['earnings']), _int(d['jobs']))).toList(),
      balance: _int(j['balance']), cashOwed: _int(j['cashOwed']), rating: _dbl(stats['rating']), acceptance: _dbl(stats['acceptance']),
      completion: _dbl(stats['completion']), byPayment: byPayment,
    );
  }
}

class ChainLeg {
  const ChainLeg({required this.jobId, required this.code, required this.from, required this.to, required this.departAt, required this.net, required this.deadheadKm, required this.loadedKm});
  final String jobId, code, from, to;
  final int departAt, net;
  final double deadheadKm, loadedKm;
  factory ChainLeg.fromJson(Json j) {
    final job = j['job'] as Json;
    return ChainLeg(jobId: _str(job['id']), code: _str(job['code']), from: _str(job['from']), to: _str(job['to']), departAt: _int(j['departAt']), net: _int(j['net']), deadheadKm: _dbl(j['deadheadKm']), loadedKm: _dbl(j['loadedKm']));
  }
}

class ChainPlan {
  const ChainPlan({required this.id, required this.legs, required this.earnings, required this.bonus, required this.totalKm, required this.emptyShare, required this.vsEmptyReturn, required this.cities, required this.hours});
  final String id;
  final List<ChainLeg> legs;
  final int earnings, bonus, vsEmptyReturn;
  final double totalKm, emptyShare, hours;
  final List<String> cities;
  factory ChainPlan.fromJson(Json j) => ChainPlan(
        id: _str(j['id']), legs: _list(j['legs'], ChainLeg.fromJson), earnings: _int(j['earnings']), bonus: _int(j['bonus']),
        totalKm: _dbl(j['totalKm']), emptyShare: _dbl(j['emptyShare']), vsEmptyReturn: _int(j['vsEmptyReturn']),
        cities: (j['cities'] as List? ?? const []).map(_str).toList(), hours: _dbl(j['hours']),
      );
}

class ChatMessage {
  const ChatMessage({required this.id, required this.senderId, required this.body, required this.image, required this.at});
  final String id, senderId, body;
  final String? image;
  final int at;
  factory ChatMessage.fromJson(Json j) => ChatMessage(id: _str(j['id']), senderId: _str(j['senderId']), body: _str(j['body']), image: j['image'] as String?, at: _int(j['createdAt'] ?? j['at']));
}

/// Events pushed over the WebSocket (LiveEvent in packages/core/contract.ts).
sealed class LiveEvent {
  const LiveEvent();
  static LiveEvent? parse(Json j) => switch (j['type']) {
        'offer.new' => OfferEvent(_str(j['jobId']), _int(j['expiresAt']), _int(j['earn']), _str(j['pickup']), _str(j['dropoff']), _dbl(j['km'])),
        'offer.revoked' => OfferRevoked(_str(j['jobId'])),
        'job.updated' => JobUpdated(_str(j['jobId']), _str(j['status'])),
        'job.message' => JobMessage(_str(j['jobId']), _str(j['senderId']), _str(j['body'])),
        'notification' => Notice(_str(j['title']), _str(j['body'])),
        _ => null,
      };
}

class OfferEvent extends LiveEvent {
  const OfferEvent(this.jobId, this.expiresAt, this.earn, this.pickup, this.dropoff, this.km);
  final String jobId, pickup, dropoff;
  final int expiresAt, earn;
  final double km;
}

class OfferRevoked extends LiveEvent {
  const OfferRevoked(this.jobId);
  final String jobId;
}

class JobUpdated extends LiveEvent {
  const JobUpdated(this.jobId, this.status);
  final String jobId, status;
}

class JobMessage extends LiveEvent {
  const JobMessage(this.jobId, this.senderId, this.body);
  final String jobId, senderId, body;
}

class Notice extends LiveEvent {
  const Notice(this.title, this.body);
  final String title, body;
}
