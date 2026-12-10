import 'dart:convert';
import 'dart:io';
import 'package:http/http.dart' as http;

class FaceRegistrationRemoteDataSource {
  final http.Client _client;
  final String baseUrl;

  FaceRegistrationRemoteDataSource({required this.baseUrl, http.Client? client})
    : _client = client ?? http.Client();

  Future<Map<String, dynamic>> registerFace({
    required File imageFile,
    required String userId,
    required String fullName,
    required String faceImagePath,
  }) async {
    final normalizedBaseUrl = baseUrl.replaceFirst(RegExp(r'/+$'), '');
    final uri = Uri.parse('$normalizedBaseUrl/api/face/register');
    final request = http.MultipartRequest('POST', uri)
      ..fields['user_id'] = userId
      ..fields['full_name'] = fullName
      ..fields['face_image_path'] = faceImagePath
      ..files.add(await http.MultipartFile.fromPath('file', imageFile.path));

    final streamed = await _client.send(request);
    final bodyText = await streamed.stream.bytesToString();

    Map<String, dynamic> decoded = {};
    if (bodyText.isNotEmpty) {
      final parsed = jsonDecode(bodyText);
      if (parsed is Map<String, dynamic>) {
        decoded = parsed;
      }
    }

    if (streamed.statusCode < 200 || streamed.statusCode >= 300) {
      final detail = decoded['detail'] ?? decoded['reason'] ?? bodyText;
      throw Exception(detail.toString());
    }

    return decoded;
  }

  void dispose() {
    _client.close();
  }
}
