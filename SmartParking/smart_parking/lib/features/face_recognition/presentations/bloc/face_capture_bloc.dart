import 'package:flutter_bloc/flutter_bloc.dart';

import '../../domain/usecases/register_face_image.dart';
import '../../domain/usecases/validate_face_image.dart';
import 'face_capture_event.dart';
import 'face_capture_state.dart';

class FaceCaptureBloc extends Bloc<FaceCaptureEvent, FaceCaptureState> {
  final ValidateFaceImage validateFaceImage;
  final RegisterFaceImage? registerFaceImage;

  FaceCaptureBloc({required this.validateFaceImage, this.registerFaceImage})
    : super(const FaceCaptureInitial()) {
    on<ValidateFaceImageEvent>(_onValidateFaceImage);
    on<RegisterFaceSubmittedEvent>(_onRegisterFaceSubmitted);
    on<ResetFaceCaptureEvent>(_onReset);
  }

  Future<void> _onValidateFaceImage(
    ValidateFaceImageEvent event,
    Emitter<FaceCaptureState> emit,
  ) async {
    emit(FaceCaptureChecking(event.imageFile));

    try {
      final result = await validateFaceImage(event.imageFile);

      if (result.isValid) {
        emit(FaceCaptureSuccess(imageFile: event.imageFile, result: result));
      } else {
        emit(FaceCaptureFailure(result.message));
      }
    } catch (e) {
      emit(FaceCaptureFailure('Không thể kiểm tra ảnh: $e'));
    }
  }

  Future<void> _onRegisterFaceSubmitted(
    RegisterFaceSubmittedEvent event,
    Emitter<FaceCaptureState> emit,
  ) async {
    final registerUseCase = registerFaceImage;
    if (registerUseCase == null) {
      emit(const FaceCaptureFailure('Chưa cấu hình dịch vụ đăng ký khuôn mặt'));
      return;
    }

    emit(FaceCaptureRegistering(event.imageFile));

    try {
      final message = await registerUseCase(
        imageFile: event.imageFile,
        userId: event.userId,
        fullName: event.fullName,
      );
      emit(FaceCaptureRegistered(imageFile: event.imageFile, message: message));
    } catch (e) {
      emit(FaceCaptureFailure(e.toString().replaceFirst('Exception: ', '')));
    }
  }

  void _onReset(ResetFaceCaptureEvent event, Emitter<FaceCaptureState> emit) {
    emit(const FaceCaptureInitial());
  }
}
