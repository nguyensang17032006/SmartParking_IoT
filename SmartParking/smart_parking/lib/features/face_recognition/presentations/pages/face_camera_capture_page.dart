import 'dart:async';
import 'dart:io';

import 'package:camera/camera.dart';
import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:smart_parking/core/theme/app_colors.dart';

import '../bloc/face_capture_bloc.dart';
import '../bloc/face_capture_event.dart';
import '../bloc/face_capture_state.dart';

class FaceCameraCapturePage extends StatefulWidget {
  final String userId;
  final String fullName;

  const FaceCameraCapturePage({
    super.key,
    required this.userId,
    required this.fullName,
  });

  @override
  State<FaceCameraCapturePage> createState() => _FaceCameraCapturePageState();
}

class _FaceCameraCapturePageState extends State<FaceCameraCapturePage>
    with WidgetsBindingObserver {
  CameraController? _cameraController;
  bool _isCameraReady = false;
  bool _isSettingUpCamera = false;
  bool _isAppActive = true;
  String? _cameraError;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _setupCamera();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      _isAppActive = true;
      _setupCamera();
      return;
    }

    _isAppActive = false;
    final controller = _cameraController;
    _cameraController = null;
    _isCameraReady = false;
    if (mounted) {
      setState(() {});
    }
    if (controller != null) {
      unawaited(controller.dispose());
    }
  }

  Future<void> _setupCamera() async {
    if (_isSettingUpCamera || !_isAppActive) return;
    _isSettingUpCamera = true;
    CameraController? controller;

    try {
      final cameras = await availableCameras();
      if (cameras.isEmpty) {
        if (!mounted) return;
        setState(() {
          _cameraError = 'Không tìm thấy camera.';
        });
        return;
      }

      final frontCamera = cameras.firstWhere(
        (camera) => camera.lensDirection == CameraLensDirection.back,
        orElse: () => cameras.first,
      );

      controller = CameraController(
        frontCamera,
        ResolutionPreset.medium,
        enableAudio: false,
      );

      await controller.initialize();
      if (!mounted || !_isAppActive) {
        await controller.dispose();
        return;
      }

      _cameraController = controller;
      setState(() {
        _isCameraReady = true;
        _cameraError = null;
      });
      controller = null;
    } catch (e) {
      await controller?.dispose();
      if (!mounted) return;
      setState(() {
        _cameraError = 'Lỗi mở camera: $e';
      });
    } finally {
      _isSettingUpCamera = false;
      if (mounted && _isAppActive && !_isCameraReady && _cameraError == null) {
        scheduleMicrotask(_setupCamera);
      }
    }
  }

  Future<void> _takePhoto() async {
    final controller = _cameraController;
    final state = context.read<FaceCaptureBloc>().state;
    final busy =
        state is FaceCaptureChecking || state is FaceCaptureRegistering;

    if (controller == null ||
        !controller.value.isInitialized ||
        controller.value.isTakingPicture ||
        busy) {
      return;
    }

    try {
      final shot = await controller.takePicture();
      if (!mounted) return;
      context.read<FaceCaptureBloc>().add(
        ValidateFaceImageEvent(File(shot.path)),
      );
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text('Chụp ảnh không thành công: $e')));
    }
  }

  void _submitRegister(File imageFile) {
    context.read<FaceCaptureBloc>().add(
      RegisterFaceSubmittedEvent(
        imageFile: imageFile,
        userId: widget.userId,
        fullName: widget.fullName,
      ),
    );
  }

  void _resetCapture() {
    context.read<FaceCaptureBloc>().add(const ResetFaceCaptureEvent());
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    final controller = _cameraController;
    _cameraController = null;
    if (controller != null) {
      unawaited(controller.dispose());
    }
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Colors.black,
      appBar: AppBar(
        title: const Text(
          'Chụp ảnh khuôn mặt',
          style: TextStyle(
            color: AppColors.surface,
            fontWeight: FontWeight.bold,
            fontSize: 19,
          ),
        ),
        foregroundColor: AppColors.surface,
        backgroundColor: AppColors.primary,
      ),
      body: SafeArea(
        child: Column(
          children: [
            Expanded(
              child: BlocConsumer<FaceCaptureBloc, FaceCaptureState>(
                listener: (context, state) {
                  if (state is FaceCaptureFailure) {
                    ScaffoldMessenger.of(context).showSnackBar(
                      SnackBar(
                        content: Text(state.message),
                        backgroundColor: Colors.red,
                      ),
                    );
                  } else if (state is FaceCaptureSuccess) {
                    ScaffoldMessenger.of(context).showSnackBar(
                      const SnackBar(
                        content: Text(
                          'Ảnh hợp lệ! Nhấn Lưu khuôn mặt để hoàn tất.',
                        ),
                        backgroundColor: Colors.green,
                      ),
                    );
                  } else if (state is FaceCaptureRegistered) {
                    ScaffoldMessenger.of(context).showSnackBar(
                      SnackBar(
                        content: Text(state.message),
                        backgroundColor: Colors.green,
                      ),
                    );
                    Navigator.of(context).pop(true);
                  }
                },
                builder: (context, state) {
                  final isBusy =
                      state is FaceCaptureChecking ||
                      state is FaceCaptureRegistering;

                  final capturedFile = switch (state) {
                    FaceCaptureChecking(:final imageFile) => imageFile,
                    FaceCaptureSuccess(:final imageFile) => imageFile,
                    FaceCaptureRegistering(:final imageFile) => imageFile,
                    FaceCaptureRegistered(:final imageFile) => imageFile,
                    FaceCaptureInitial() => null,
                    _ => null,
                  };

                  final errorMessage = state is FaceCaptureFailure
                      ? state.message
                      : _cameraError;

                  final loadingText = switch (state) {
                    FaceCaptureRegistering() =>
                      'Đang lưu khuôn mặt lên hệ thống...',
                    _ => 'Đang kiểm tra ảnh...',
                  };

                  return Stack(
                    fit: StackFit.expand,
                    children: [
                      if (capturedFile != null)
                        Image.file(capturedFile, fit: BoxFit.cover)
                      else if (errorMessage != null)
                        Center(
                          child: Padding(
                            padding: const EdgeInsets.all(20),
                            child: Text(
                              errorMessage,
                              textAlign: TextAlign.center,
                              style: const TextStyle(color: Colors.white),
                            ),
                          ),
                        )
                      else if (_isCameraReady && _cameraController != null)
                        CameraPreview(_cameraController!)
                      else
                        const Center(
                          child: CircularProgressIndicator(color: Colors.white),
                        ),
                      if (isBusy)
                        Container(
                          color: Colors.black54,
                          child: Center(
                            child: Column(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                const CircularProgressIndicator(
                                  color: Colors.white,
                                ),
                                const SizedBox(height: 12),
                                Text(
                                  loadingText,
                                  style: const TextStyle(
                                    color: Colors.white,
                                    fontSize: 15,
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ),
                    ],
                  );
                },
              ),
            ),
            BlocBuilder<FaceCaptureBloc, FaceCaptureState>(
              builder: (context, state) {
                final isBusy =
                    state is FaceCaptureChecking ||
                    state is FaceCaptureRegistering;
                final canRegister = state is FaceCaptureSuccess;
                final showRetake =
                    state is FaceCaptureSuccess ||
                    state is FaceCaptureRegistering ||
                    state is FaceCaptureFailure;

                return Container(
                  color: AppColors.surface,
                  padding: const EdgeInsets.all(16),
                  child: Row(
                    children: [
                      if (showRetake)
                        Expanded(
                          child: SizedBox(
                            height: 50,
                            child: OutlinedButton.icon(
                              onPressed: isBusy ? null : _resetCapture,
                              icon: const Icon(Icons.refresh),
                              label: const Text('Chụp lại'),
                              style: OutlinedButton.styleFrom(
                                foregroundColor: AppColors.primary,
                                side: BorderSide(color: AppColors.primary),
                              ),
                            ),
                          ),
                        ),
                      if (canRegister) ...[
                        const SizedBox(width: 12),
                        Expanded(
                          child: SizedBox(
                            height: 50,
                            child: ElevatedButton.icon(
                              onPressed: isBusy
                                  ? null
                                  : () => _submitRegister(state.imageFile),
                              icon: const Icon(Icons.check_circle),
                              label: const Text('Lưu khuôn mặt'),
                              style: ElevatedButton.styleFrom(
                                backgroundColor: AppColors.primary,
                                foregroundColor: AppColors.surface,
                              ),
                            ),
                          ),
                        ),
                      ],
                      if (!showRetake)
                        Expanded(
                          child: SizedBox(
                            height: 50,
                            child: ElevatedButton.icon(
                              onPressed: (_isCameraReady && !isBusy)
                                  ? _takePhoto
                                  : null,
                              icon: const Icon(Icons.camera),
                              label: Text(
                                isBusy ? 'Đang xử lý...' : 'Chụp ảnh',
                              ),
                              style: ElevatedButton.styleFrom(
                                backgroundColor: AppColors.primary,
                                foregroundColor: AppColors.surface,
                              ),
                            ),
                          ),
                        ),
                    ],
                  ),
                );
              },
            ),
          ],
        ),
      ),
    );
  }
}
