import '../entities/profile.dart';

abstract class ProfileRepository {
  Future<Profile> getCurrentProfile();

  Future<void> updateProfile(Profile profile);
}
