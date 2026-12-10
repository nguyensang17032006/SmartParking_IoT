import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:smart_parking/core/theme/app_spacing.dart';
import 'package:smart_parking/core/theme/app_text_styles.dart';
import 'package:smart_parking/features/profile/presentation/viewmodels/profile_view_model.dart';

class EditProfilePage extends StatefulWidget {
  final ProfileViewModel viewModel;

  const EditProfilePage({super.key, required this.viewModel});

  @override
  State<EditProfilePage> createState() => _EditProfilePageState();
}

class _EditProfilePageState extends State<EditProfilePage> {
  static const primary = Color(0xFFF0194B);
  static const navy = Color(0xFF111A31);
  static const secondary = Color(0xFF8791A4);
  static const inputBackground = Color(0xFFF6F8FB);
  static const inputBorder = Color(0xFFE0E5EE);

  final _formKey = GlobalKey<FormState>();
  final _nameController = TextEditingController();
  final _phoneController = TextEditingController();
  final _emailController = TextEditingController();
  final _addressController = TextEditingController();

  DateTime? _birthday;
  String? _populatedUserId;

  @override
  void initState() {
    super.initState();
    widget.viewModel.addListener(_onViewModelChanged);
    widget.viewModel.loadProfile();
  }

  @override
  void dispose() {
    widget.viewModel.removeListener(_onViewModelChanged);
    widget.viewModel.dispose();
    _nameController.dispose();
    _phoneController.dispose();
    _emailController.dispose();
    _addressController.dispose();
    super.dispose();
  }

  void _onViewModelChanged() {
    final profile = widget.viewModel.profile;
    if (profile != null && _populatedUserId != profile.userId) {
      _populatedUserId = profile.userId;
      _nameController.text = profile.fullName;
      _phoneController.text = profile.phone;
      _emailController.text = profile.email;
      _addressController.text = profile.address;
      _birthday = profile.birthday;
    }

    if (mounted) setState(() {});
  }

  Future<void> _pickBirthday() async {
    final now = DateTime.now();
    final date = await showDatePicker(
      context: context,
      initialDate: _birthday ?? DateTime(2000),
      firstDate: DateTime(1900),
      lastDate: now,
    );

    if (date != null && mounted) {
      setState(() => _birthday = date);
    }
  }

  String get _formattedBirthday {
    final date = _birthday;
    if (date == null) return 'Chọn ngày sinh';
    return '${date.day.toString().padLeft(2, '0')}/'
        '${date.month.toString().padLeft(2, '0')}/'
        '${date.year}';
  }

  Future<void> _saveProfile() async {
    if (!_formKey.currentState!.validate()) return;
    final profile = widget.viewModel.profile;
    if (profile == null) return;

    final saved = await widget.viewModel.update(
      profile.withChanges(
        fullName: _nameController.text.trim(),
        phone: _phoneController.text.trim(),
        birthday: _birthday,
        address: _addressController.text.trim(),
      ),
    );

    if (!mounted) return;
    if (!saved) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            widget.viewModel.errorMessage ?? 'Không thể lưu thông tin cá nhân.',
          ),
        ),
      );
      return;
    }

    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(content: Text('Đã cập nhật thông tin cá nhân.')),
    );
    Navigator.pop(context, true);
  }

  Widget _buildField({
    required String label,
    required TextEditingController controller,
    TextInputType? keyboardType,
    List<TextInputFormatter>? inputFormatters,
    String? Function(String?)? validator,
    bool readOnly = false,
  }) {
    return Padding(
      padding: const EdgeInsets.only(bottom: AppSpacing.lg),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            label,
            style: AppTextStyles.bodySmall.copyWith(color: secondary),
          ),
          AppSpacing.gapXS,
          TextFormField(
            controller: controller,
            keyboardType: keyboardType,
            inputFormatters: inputFormatters,
            validator: validator,
            readOnly: readOnly,
            style: AppTextStyles.bodyMedium.copyWith(color: navy),
            decoration: InputDecoration(
              filled: true,
              fillColor: inputBackground,
              contentPadding: AppSpacing.inputPadding,
              errorStyle: AppTextStyles.bodySmall.copyWith(color: Colors.red),
              border: OutlineInputBorder(
                borderRadius: BorderRadius.circular(12),
                borderSide: const BorderSide(color: inputBorder),
              ),
              enabledBorder: OutlineInputBorder(
                borderRadius: BorderRadius.circular(12),
                borderSide: const BorderSide(color: inputBorder),
              ),
            ),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final viewModel = widget.viewModel;

    return Scaffold(
      backgroundColor: Colors.white,
      appBar: AppBar(
        backgroundColor: Colors.white,
        elevation: 0,
        centerTitle: true,
        title: Text(
          'Thông tin cá nhân',
          style: AppTextStyles.titleMedium.copyWith(color: navy),
        ),
      ),
      body: SafeArea(
        child: viewModel.isLoading && viewModel.profile == null
            ? const Center(child: CircularProgressIndicator())
            : viewModel.profile == null
            ? Center(
                child: Padding(
                  padding: const EdgeInsets.all(AppSpacing.lg),
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text(
                        viewModel.errorMessage ??
                            'Không thể tải thông tin cá nhân.',
                        textAlign: TextAlign.center,
                      ),
                      AppSpacing.gapMD,
                      OutlinedButton(
                        onPressed: viewModel.isLoading
                            ? null
                            : viewModel.loadProfile,
                        child: const Text('Thử lại'),
                      ),
                    ],
                  ),
                ),
              )
            : Form(
                key: _formKey,
                child: SingleChildScrollView(
                  padding: const EdgeInsets.all(AppSpacing.lg),
                  child: Column(
                    children: [
                      const CircleAvatar(
                        radius: 48,
                        backgroundColor: Color(0xFFE5EAF3),
                        child: Icon(
                          Icons.person_outline,
                          size: 58,
                          color: secondary,
                        ),
                      ),
                      AppSpacing.gapSM,
                      Text(
                        'Ảnh đại diện (chưa hỗ trợ thay ảnh)',
                        style: AppTextStyles.bodySmall.copyWith(
                          color: secondary,
                        ),
                      ),
                      AppSpacing.gapXXL,
                      _buildField(
                        label: 'Họ tên',
                        controller: _nameController,
                        validator: (value) {
                          if (value == null || value.trim().isEmpty) {
                            return 'Vui lòng nhập họ tên';
                          }
                          return null;
                        },
                      ),
                      _buildField(
                        label: 'Số điện thoại',
                        controller: _phoneController,
                        keyboardType: TextInputType.phone,
                        inputFormatters: [
                          FilteringTextInputFormatter.digitsOnly,
                          LengthLimitingTextInputFormatter(10),
                        ],
                        validator: (value) {
                          if (!RegExp(r'^0\d{9}$').hasMatch(value ?? '')) {
                            return 'Số điện thoại phải gồm 10 chữ số';
                          }
                          return null;
                        },
                      ),
                      _buildField(
                        label: 'Email (từ tài khoản đăng nhập)',
                        controller: _emailController,
                        keyboardType: TextInputType.emailAddress,
                        readOnly: true,
                      ),
                      Align(
                        alignment: Alignment.centerLeft,
                        child: Text(
                          'Ngày sinh',
                          style: AppTextStyles.bodySmall.copyWith(
                            color: secondary,
                          ),
                        ),
                      ),
                      AppSpacing.gapXS,
                      InkWell(
                        onTap: _pickBirthday,
                        borderRadius: BorderRadius.circular(12),
                        child: Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: AppSpacing.md,
                            vertical: AppSpacing.md,
                          ),
                          decoration: BoxDecoration(
                            color: inputBackground,
                            borderRadius: BorderRadius.circular(12),
                            border: Border.all(color: inputBorder),
                          ),
                          child: Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              Text(
                                _formattedBirthday,
                                style: AppTextStyles.bodyMedium.copyWith(
                                  color: navy,
                                ),
                              ),
                              const Icon(
                                Icons.calendar_today_outlined,
                                size: 19,
                                color: secondary,
                              ),
                            ],
                          ),
                        ),
                      ),
                      AppSpacing.gapLG,
                      _buildField(
                        label: 'Địa chỉ',
                        controller: _addressController,
                      ),
                      AppSpacing.gapMD,
                      SizedBox(
                        width: double.infinity,
                        height: 52,
                        child: ElevatedButton(
                          onPressed: viewModel.isSaving ? null : _saveProfile,
                          style: ElevatedButton.styleFrom(
                            backgroundColor: primary,
                            foregroundColor: Colors.white,
                            elevation: 0,
                            shape: RoundedRectangleBorder(
                              borderRadius: BorderRadius.circular(12),
                            ),
                          ),
                          child: viewModel.isSaving
                              ? const SizedBox(
                                  width: 22,
                                  height: 22,
                                  child: CircularProgressIndicator(
                                    strokeWidth: 2,
                                    color: Colors.white,
                                  ),
                                )
                              : Text(
                                  'Lưu thay đổi',
                                  style: AppTextStyles.buttonLarge.copyWith(
                                    color: Colors.white,
                                  ),
                                ),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
      ),
    );
  }
}
