import '../../domain/entities/profile.dart';

class ProfileModel {
  final String userId;
  final String fullName;
  final String phone;
  final String email;
  final DateTime? birthday;
  final String address;

  const ProfileModel({
    required this.userId,
    required this.fullName,
    required this.phone,
    required this.email,
    required this.birthday,
    required this.address,
  });

  factory ProfileModel.fromSources({
    required String userId,
    required String? email,
    required Map<String, dynamic> metadata,
    required Map<String, dynamic> profileData,
  }) {
    final birthdayValue = metadata['birthday']?.toString();
    return ProfileModel(
      userId: userId,
      fullName:
          _value(metadata['full_name']) ?? _value(profileData['full_name']) ?? '',
      phone: _value(metadata['phone']) ?? _value(profileData['phone']) ?? '',
      email: email ?? _value(profileData['email']) ?? '',
      birthday: birthdayValue == null || birthdayValue.isEmpty
          ? null
          : DateTime.tryParse(birthdayValue),
      address: _value(metadata['address']) ?? '',
    );
  }

  factory ProfileModel.fromEntity(Profile profile) {
    return ProfileModel(
      userId: profile.userId,
      fullName: profile.fullName,
      phone: profile.phone,
      email: profile.email,
      birthday: profile.birthday,
      address: profile.address,
    );
  }

  Profile toEntity() {
    return Profile(
      userId: userId,
      fullName: fullName,
      phone: phone,
      email: email,
      birthday: birthday,
      address: address,
    );
  }

  Map<String, dynamic> toUserMetadata() => {
    'full_name': fullName,
    'phone': phone,
    'birthday': birthday == null ? null : _dateOnly(birthday!),
    'address': address,
  };

  Map<String, dynamic> toProfileRow() => {
    'id': userId,
    'full_name': fullName,
    'phone': phone,
    'email': email,
  };

  static String? _value(dynamic value) {
    final text = value?.toString().trim();
    return text == null || text.isEmpty ? null : text;
  }

  static String _dateOnly(DateTime date) {
    final year = date.year.toString().padLeft(4, '0');
    final month = date.month.toString().padLeft(2, '0');
    final day = date.day.toString().padLeft(2, '0');
    return '$year-$month-$day';
  }
}
