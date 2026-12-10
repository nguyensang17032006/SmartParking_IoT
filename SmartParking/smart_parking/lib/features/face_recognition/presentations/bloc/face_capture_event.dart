import 'dart:io';

import 'package:equatable/equatable.dart';

abstract class FaceCaptureEvent extends Equatable {
  const FaceCaptureEvent();

  @override
  List<Object?> get props => [];
}

class ValidateFaceImageEvent extends FaceCaptureEvent {
  final File imageFile;

  const ValidateFaceImageEvent(this.imageFile);

  @override
  List<Object?> get props => [imageFile.path];
}

class RegisterFaceSubmittedEvent extends FaceCaptureEvent {
  final File imageFile;
  final String userId;
  final String fullName;

  const RegisterFaceSubmittedEvent({
    required this.imageFile,
    required this.userId,
    required this.fullName,
  });

  @override
  List<Object?> get props => [imageFile.path, userId, fullName];
}

class ResetFaceCaptureEvent extends FaceCaptureEvent {
  const ResetFaceCaptureEvent();
}
