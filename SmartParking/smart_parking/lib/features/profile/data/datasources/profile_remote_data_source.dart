import 'package:supabase_flutter/supabase_flutter.dart';

import '../models/profile_model.dart';

abstract class ProfileRemoteDataSource {
  Future<ProfileModel> getCurrentProfile();

  Future<void> updateProfile(ProfileModel profile);
}

class ProfileRemoteDataSourceImpl implements ProfileRemoteDataSource {
  final SupabaseClient supabase;

  const ProfileRemoteDataSourceImpl(this.supabase);

  @override
  Future<ProfileModel> getCurrentProfile() async {
    final user = supabase.auth.currentUser;
    if (user == null) {
      throw StateError('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
    }

    final row = await supabase
        .from('profiles')
        .select('full_name, phone, email')
        .eq('id', user.id)
        .maybeSingle();

    return ProfileModel.fromSources(
      userId: user.id,
      email: user.email,
      metadata: user.userMetadata ?? const <String, dynamic>{},
      profileData: row ?? const <String, dynamic>{},
    );
  }

  @override
  Future<void> updateProfile(ProfileModel profile) async {
    final user = supabase.auth.currentUser;
    if (user == null || user.id != profile.userId) {
      throw StateError('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
    }

    final metadata = <String, dynamic>{
      ...?user.userMetadata,
      ...profile.toUserMetadata(),
    };
    await supabase.auth.updateUser(
      UserAttributes(data: metadata),
    );
    await supabase
        .from('profiles')
        .upsert(profile.toProfileRow(), onConflict: 'id');
  }
}
