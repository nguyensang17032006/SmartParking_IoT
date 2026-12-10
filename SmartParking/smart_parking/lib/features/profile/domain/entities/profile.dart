class Profile {
  final String userId;
  final String fullName;
  final String phone;
  final String email;
  final DateTime? birthday;
  final String address;

  const Profile({
    required this.userId,
    required this.fullName,
    required this.phone,
    required this.email,
    required this.birthday,
    required this.address,
  });

  Profile withChanges({
    required String fullName,
    required String phone,
    required DateTime? birthday,
    required String address,
  }) {
    return Profile(
      userId: userId,
      fullName: fullName,
      phone: phone,
      email: email,
      birthday: birthday,
      address: address,
    );
  }
}
