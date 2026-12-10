import '../entities/profile.dart';
import '../repositories/profile_repository.dart';

class GetCurrentProfile {
  final ProfileRepository repository;

  const GetCurrentProfile(this.repository);

  Future<Profile> call() => repository.getCurrentProfile();
}
