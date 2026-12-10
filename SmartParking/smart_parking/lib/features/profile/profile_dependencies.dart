import 'package:supabase_flutter/supabase_flutter.dart';

import 'data/datasources/profile_remote_data_source.dart';
import 'data/repositories/profile_repository_impl.dart';
import 'domain/usecases/get_current_profile.dart';
import 'domain/usecases/update_profile.dart';
import 'presentation/viewmodels/profile_view_model.dart';

ProfileViewModel createProfileViewModel() {
  final dataSource = ProfileRemoteDataSourceImpl(Supabase.instance.client);
  final repository = ProfileRepositoryImpl(dataSource);

  return ProfileViewModel(
    getCurrentProfile: GetCurrentProfile(repository),
    updateProfileUseCase: UpdateProfile(repository),
  );
}
