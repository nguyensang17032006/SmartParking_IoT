import 'dart:io';

import '../../domain/repositories/face_registration_repository.dart';
import '../datasources/face_image_storage_datasource.dart';
import '../datasources/face_registration_remote_datasource.dart';

class FaceRegistrationRepositoryImpl implements FaceRegistrationRepository {
  final FaceRegistrationRemoteDataSource remoteDataSource;
  final FaceImageStorageDataSource storageDataSource;

  const FaceRegistrationRepositoryImpl({
    required this.remoteDataSource,
    required this.storageDataSource,
  });

  @override
  Future<String> registerFace({
    required File imageFile,
    required String userId,
    required String fullName,
  }) async {
    final faceImagePath = await storageDataSource.uploadFaceImage(
      imageFile: imageFile,
      userId: userId,
    );

    try {
      final result = await remoteDataSource.registerFace(
        imageFile: imageFile,
        userId: userId,
        fullName: fullName,
        faceImagePath: faceImagePath,
      );

      if (result['accepted'] != true) {
        throw Exception(
          (result['reason'] ?? 'Backend từ chối lưu khuôn mặt').toString(),
        );
      }

      final successMessage =
          (result['reason'] ?? 'Đăng ký khuôn mặt thành công').toString();
      try {
        await storageDataSource.updateProfileFaceImagePath(
          userId: userId,
          path: faceImagePath,
        );
      } catch (error) {
        return '$successMessage. Cảnh báo: chưa cập nhật được ảnh hồ sơ ($error).';
      }

      return successMessage;
    } catch (error) {
      try {
        await storageDataSource.deleteFaceImage(faceImagePath);
      } catch (cleanupError) {
        throw Exception(
          'Đăng ký thất bại: $error. Không thể xóa ảnh đã tải lên: $cleanupError',
        );
      }
      rethrow;
    }
  }
}
