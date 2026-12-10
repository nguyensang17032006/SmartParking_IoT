import 'package:flutter/foundation.dart';

import '../../domain/entities/profile.dart';
import '../../domain/usecases/get_current_profile.dart';
import '../../domain/usecases/update_profile.dart';

class ProfileViewModel extends ChangeNotifier {
  final GetCurrentProfile getCurrentProfile;
  final UpdateProfile updateProfileUseCase;

  ProfileViewModel({
    required this.getCurrentProfile,
    required this.updateProfileUseCase,
  });

  Profile? profile;
  bool isLoading = false;
  bool isSaving = false;
  String? errorMessage;

  Future<void> loadProfile() async {
    isLoading = true;
    errorMessage = null;
    notifyListeners();

    try {
      profile = await getCurrentProfile();
    } catch (error) {
      errorMessage = _errorMessage(error);
    } finally {
      isLoading = false;
      notifyListeners();
    }
  }

  Future<bool> update(Profile updatedProfile) async {
    if (isSaving) return false;
    isSaving = true;
    errorMessage = null;
    notifyListeners();

    try {
      await updateProfileUseCase(updatedProfile);
      profile = updatedProfile;
      return true;
    } catch (error) {
      errorMessage = _errorMessage(error);
      return false;
    } finally {
      isSaving = false;
      notifyListeners();
    }
  }

  String _errorMessage(Object error) {
    return error.toString().replaceFirst('Exception: ', '');
  }
}
