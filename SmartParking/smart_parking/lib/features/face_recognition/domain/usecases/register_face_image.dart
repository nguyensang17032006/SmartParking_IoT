import 'dart:io';
import '../repositories/face_registration_repository.dart';

class RegisterFaceImage {
  final FaceRegistrationRepository repository;

  const RegisterFaceImage(this.repository);

  Future<String> call({
    required File imageFile,
    required String userId,
    required String fullName,
  }) {
    return repository.registerFace(
      imageFile: imageFile,
      userId: userId,
      fullName: fullName,
    );
  }
}
