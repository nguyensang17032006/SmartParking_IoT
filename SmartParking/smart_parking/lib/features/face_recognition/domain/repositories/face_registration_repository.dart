import 'dart:io';

abstract class FaceRegistrationRepository {
  Future<String> registerFace({
    required File imageFile,
    required String userId,
    required String fullName,
  });
}
