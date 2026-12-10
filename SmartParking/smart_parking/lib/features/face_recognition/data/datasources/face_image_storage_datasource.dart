import 'dart:io';

import 'package:supabase_flutter/supabase_flutter.dart';

class FaceImageStorageDataSource {
  static const bucketName = 'face-images';

  final SupabaseClient supabase;

  const FaceImageStorageDataSource(this.supabase);

  Future<String> uploadFaceImage({
    required File imageFile,
    required String userId,
  }) async {
    final path = '$userId/${DateTime.now().microsecondsSinceEpoch}.jpg';

    await supabase.storage
        .from(bucketName)
        .upload(
          path,
          imageFile,
          fileOptions: const FileOptions(contentType: 'image/jpeg'),
        );

    return path;
  }

  Future<void> deleteFaceImage(String path) async {
    await supabase.storage.from(bucketName).remove([path]);
  }

  Future<void> updateProfileFaceImagePath({
    required String userId,
    required String path,
  }) async {
    final rows = await supabase
        .from('profiles')
        .update({'face_image_path': path})
        .eq('id', userId)
        .select('id');

    if (rows.isEmpty) {
      throw StateError('Không tìm thấy hồ sơ để cập nhật ảnh khuôn mặt.');
    }
  }
}
