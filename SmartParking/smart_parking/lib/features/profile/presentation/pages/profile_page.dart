import 'package:flutter/material.dart';

import 'package:smart_parking/core/routes/app_routes.dart';
import 'package:smart_parking/core/theme/app_spacing.dart';
import 'package:smart_parking/core/theme/app_text_styles.dart';
import 'package:smart_parking/features/face_recognition/data/datasources/face_image_storage_datasource.dart';
import 'package:smart_parking/features/profile/presentation/pages/face_register_page.dart';
import 'package:smart_parking/features/profile/profile_dependencies.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../../widgets/profile_menu_item.dart';
import 'edit_profile_page.dart';

class ProfilePage extends StatefulWidget {
  const ProfilePage({super.key});

  @override
  State<ProfilePage> createState() => _ProfilePageState();
}

class _ProfilePageState extends State<ProfilePage> {
  static const navy = Color(0xFF111A31);
  static const secondary = Color(0xFF8791A4);

  String? _faceImageUrl;
  String? _faceImageError;

  @override
  void initState() {
    super.initState();
    _loadFaceImage();
  }

  Future<void> _loadFaceImage() async {
    final client = Supabase.instance.client;
    final user = client.auth.currentUser;
    if (user == null) return;

    try {
      final profile = await client
          .from('profiles')
          .select('face_image_path')
          .eq('id', user.id)
          .maybeSingle();
      final path = profile?['face_image_path'] as String?;

      if (path == null || path.isEmpty) {
        if (!mounted) return;
        setState(() {
          _faceImageUrl = null;
          _faceImageError = null;
        });
        return;
      }

      final signedUrl = await client.storage
          .from(FaceImageStorageDataSource.bucketName)
          .createSignedUrl(path, 60 * 60);
      if (!mounted) return;

      setState(() {
        _faceImageUrl = signedUrl;
        _faceImageError = null;
      });
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _faceImageUrl = null;
        _faceImageError = 'Không thể tải ảnh khuôn mặt: $error';
      });
    }
  }

  void showComingSoon(BuildContext context, String feature) {
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(
          '$feature sẽ được phát triển sau',
          style: AppTextStyles.bodyMedium,
        ),
      ),
    );
  }

  Future<void> _confirmAndSignOut(BuildContext context) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('Đăng xuất'),
        content: const Text('Bạn có chắc muốn đăng xuất không?'),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialogContext, false),
            child: const Text('Hủy'),
          ),
          TextButton(
            onPressed: () => Navigator.pop(dialogContext, true),
            child: const Text('Đăng xuất'),
          ),
        ],
      ),
    );

    if (confirmed != true) return;

    try {
      await Supabase.instance.client.auth.signOut();
      if (!context.mounted) return;
      Navigator.of(
        context,
      ).pushNamedAndRemoveUntil(AppRoutes.login, (route) => false);
    } on AuthException catch (error) {
      if (!context.mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Đăng xuất thất bại: ${error.message}')),
      );
    } catch (error) {
      if (!context.mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text('Đăng xuất thất bại: $error')));
    }
  }

  @override
  Widget build(BuildContext context) {
    final user = Supabase.instance.client.auth.currentUser;
    final userMetadata = user?.userMetadata ?? const <String, dynamic>{};
    final fullName = userMetadata['full_name']?.toString().trim();
    final phone = userMetadata['phone']?.toString().trim();

    return SafeArea(
      child: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(
          AppSpacing.lg,
          AppSpacing.xl,
          AppSpacing.lg,
          AppSpacing.xl,
        ),
        child: Column(
          children: [
            Align(
              alignment: Alignment.centerRight,
              child: IconButton(
                icon: const Icon(Icons.settings_outlined),
                onPressed: () => showComingSoon(context, 'Cài đặt'),
              ),
            ),

            CircleAvatar(
              radius: 43,
              backgroundColor: const Color(0xFFE5EAF3),
              backgroundImage: _faceImageUrl == null
                  ? null
                  : NetworkImage(_faceImageUrl!),
              child: _faceImageUrl == null
                  ? const Icon(Icons.person_outline, size: 52, color: secondary)
                  : null,
            ),
            if (_faceImageError != null) ...[
              const SizedBox(height: 8),
              Text(
                _faceImageError!,
                textAlign: TextAlign.center,
                style: const TextStyle(color: Colors.red, fontSize: 12),
              ),
            ],

            AppSpacing.gapSM,

            Text(
              fullName == null || fullName.isEmpty
                  ? user?.email ?? 'Người dùng'
                  : fullName,
              style: AppTextStyles.headingSmall.copyWith(color: navy),
            ),

            AppSpacing.gapXXS,

            Text(
              phone == null || phone.isEmpty ? user?.phone ?? '' : phone,
              style: AppTextStyles.bodySmall.copyWith(color: secondary),
            ),

            AppSpacing.gapXXL,

            Container(
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(18),
                boxShadow: [
                  BoxShadow(
                    color: Colors.black.withValues(alpha: 0.04),
                    blurRadius: 18,
                  ),
                ],
              ),
              child: Column(
                children: [
                  ProfileMenuItem(
                    icon: Icons.person_outline,
                    title: 'Thông tin cá nhân',
                    onTap: () async {
                      final saved = await Navigator.push<bool>(
                        context,
                        MaterialPageRoute(
                          builder: (_) => EditProfilePage(
                            viewModel: createProfileViewModel(),
                          ),
                        ),
                      );
                      if (saved == true && mounted) setState(() {});
                    },
                  ),

                  const Divider(height: 1),

                  ProfileMenuItem(
                    icon: Icons.person_outline,
                    title: 'Đăng kí nhận diện khuôn mặt',
                    onTap: () async {
                      final registered = await Navigator.push<bool>(
                        context,
                        MaterialPageRoute(
                          builder: (_) => FaceRegisterofilePage(),
                        ),
                      );
                      if (registered == true) {
                        await _loadFaceImage();
                      }
                    },
                  ),

                  const Divider(height: 1),

                  ProfileMenuItem(
                    icon: Icons.help_outline,
                    title: 'Trung tâm hỗ trợ',
                    onTap: () => showComingSoon(context, 'Hỗ trợ'),
                  ),

                  const Divider(height: 1),

                  ProfileMenuItem(
                    icon: Icons.settings_outlined,
                    title: 'Cài đặt',
                    onTap: () => showComingSoon(context, 'Cài đặt'),
                  ),

                  const Divider(height: 1),

                  ProfileMenuItem(
                    icon: Icons.logout,
                    title: 'Đăng xuất',
                    onTap: () => _confirmAndSignOut(context),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
