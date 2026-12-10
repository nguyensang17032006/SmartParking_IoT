import '../../domain/entities/profile.dart';
import '../../domain/repositories/profile_repository.dart';
import '../datasources/profile_remote_data_source.dart';
import '../models/profile_model.dart';

class ProfileRepositoryImpl implements ProfileRepository {
  final ProfileRemoteDataSource dataSource;

  const ProfileRepositoryImpl(this.dataSource);

  @override
  Future<Profile> getCurrentProfile() async {
    final profile = await dataSource.getCurrentProfile();
    return profile.toEntity();
  }

  @override
  Future<void> updateProfile(Profile profile) {
    return dataSource.updateProfile(ProfileModel.fromEntity(profile));
  }
}
