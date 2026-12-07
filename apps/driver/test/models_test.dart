import 'package:flutter_test/flutter_test.dart';
import 'package:fourgo_driver/core/api/models.dart';

/// The JSON below is a real /api/driver/state response shape (trimmed). If the server contract changes,
/// this test is the first thing to break.
void main() {
  final job = {
    'id': 'j_1', 'code': 'FG-12345', 'status': 'in_transit', 'mode': 'now', 'vanSize': 'M', 'helpers': 1, 'category': 'studio',
    'items': [{'id': 'bed', 'label': 'Bed', 'qty': 1, 'm3': 1.2}],
    'pickup': {'lat': 36.75, 'lng': 3.04, 'label': 'Didouche Mourad', 'floor': 2, 'lift': false},
    'dropoff': {'lat': 36.74, 'lng': 3.03, 'label': 'Hydra', 'floor': 0, 'lift': true},
    'stops': [], 'payment': 'cash',
    'price': {'total': 4310, 'driverNet': 3580, 'distanceKm': 2.1, 'durationMin': 9, 'extras': 0},
    'extras': [{'id': 'x1', 'label': 'Wardrobe', 'amount': 800, 'status': 'pending'}],
    'proof': {'pickup': ['/api/files/a.jpg', '/api/files/b.jpg'], 'dropoff': []},
    'customer': {'name': 'Amina Benali', 'phone': '+213550000001', 'rating': 4.9},
  };

  test('parses a job', () {
    final j = Job.fromJson(job);
    expect(j.status, JobStatus.inTransit);
    expect(j.status.isActive, isTrue);
    expect(j.price.driverNet, 3580);
    expect(j.hasPendingExtra, isTrue);
    expect(j.customer!.firstName, 'Amina');
    expect(j.pickup.floorText, 'Floor 2 · no lift');
    expect(j.proofPickup, hasLength(2));
  });

  test('parses driver state and computes clock skew', () {
    final now = DateTime.now().millisecondsSinceEpoch;
    final s = DriverState.fromJson({
      'driver': {'userId': 'u_1', 'name': 'Yacine Mansouri', 'status': 'approved', 'vanSize': 'M', 'vanModel': 'Renault Master', 'plate': '12345-120-16', 'online': true, 'lat': 36.75, 'lng': 3.05, 'rating': 4.92, 'jobsDone': 312, 'acceptance': 0.94, 'cashOwed': 0, 'balance': 12000, 'docs': {'licence': {'status': 'approved'}}},
      'offer': {...job, 'status': 'searching', 'expiresAt': now + 20000, 'pickupKm': 0.4},
      'active': null, 'assigned': [], 'today': {'jobs': 3, 'earnings': 9800}, 'returnLoads': [], 'cashLimit': 8000, 'freeWaitMin': 15,
      'serverTime': now + 1500,
    });
    expect(s.driver.approved, isTrue);
    expect(s.offer!.pickupKm, 0.4);
    expect(s.todayEarnings, 9800);
    expect(s.serverSkewMs, inInclusiveRange(1000, 2000));
  });

  test('unknown status and missing fields do not crash', () {
    final j = Job.fromJson({...job, 'status': 'teleporting', 'extras': null, 'items': null, 'customer': null});
    expect(j.status, JobStatus.unknown);
    expect(j.items, isEmpty);
    expect(j.customer, isNull);
  });

  test('parses live events', () {
    expect(LiveEvent.parse({'type': 'offer.new', 'jobId': 'j_1', 'expiresAt': 1, 'earn': 3580, 'pickup': 'A', 'dropoff': 'B', 'km': 0.4}), isA<OfferEvent>());
    expect(LiveEvent.parse({'type': 'job.updated', 'jobId': 'j_1', 'status': 'arriving'}), isA<JobUpdated>());
    expect(LiveEvent.parse({'type': 'something.else'}), isNull);
  });
}
