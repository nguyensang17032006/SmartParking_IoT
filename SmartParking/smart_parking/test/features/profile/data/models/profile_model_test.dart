import 'package:flutter_test/flutter_test.dart';
import 'package:smart_parking/features/profile/data/models/profile_model.dart';

void main() {
  group('ProfileModel.fromSources', () {
    test('uses session profile metadata and auth email', () {
      final profile = ProfileModel.fromSources(
        userId: 'user-1',
        email: 'session@example.com',
        metadata: {
          'full_name': 'Session Name',
          'phone': '0912345678',
          'birthday': '2004-10-28',
          'address': 'District 1',
        },
        profileData: {
          'full_name': 'Database Name',
          'phone': '0987654321',
          'email': 'database@example.com',
        },
      );

      expect(profile.userId, 'user-1');
      expect(profile.fullName, 'Session Name');
      expect(profile.phone, '0912345678');
      expect(profile.email, 'session@example.com');
      expect(profile.birthday, DateTime(2004, 10, 28));
      expect(profile.address, 'District 1');
    });

    test('falls back to profile row when session metadata is absent', () {
      final profile = ProfileModel.fromSources(
        userId: 'user-2',
        email: null,
        metadata: const {},
        profileData: {
          'full_name': 'Database Name',
          'phone': '0912345678',
          'email': 'database@example.com',
        },
      );

      expect(profile.fullName, 'Database Name');
      expect(profile.phone, '0912345678');
      expect(profile.email, 'database@example.com');
      expect(profile.birthday, isNull);
      expect(profile.address, isEmpty);
    });
  });
}
