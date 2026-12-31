import 'dart:typed_data';

import 'package:firebase_auth/firebase_auth.dart';
import 'package:firebase_storage/firebase_storage.dart';

class FirebaseMediaService {
  FirebaseMediaService({FirebaseStorage? storage})
      : _storage = storage ?? FirebaseStorage.instance;

  final FirebaseStorage _storage;

  static const maxImageBytes = 3 * 1024 * 1024;
  static const allowedImageTypes = <String>{
    'image/jpeg',
    'image/png',
    'image/webp',
  };

  Future<String> uploadCreatorDraftImage({
    required String discoveryId,
    required String fileName,
    required Uint8List bytes,
    required String contentType,
  }) async {
    final user = FirebaseAuth.instance.currentUser;
    if (user == null || !user.emailVerified) {
      throw StateError('Inicia sessão com um email confirmado para enviar imagens.');
    }
    if (discoveryId.trim().isEmpty || discoveryId.contains('/')) {
      throw ArgumentError.value(discoveryId, 'discoveryId', 'Identificador inválido.');
    }
    if (bytes.isEmpty || bytes.lengthInBytes > maxImageBytes) {
      throw StateError('A imagem deve ter menos de 3 MB. Redimensiona-a antes de enviar.');
    }
    if (!allowedImageTypes.contains(contentType.toLowerCase())) {
      throw StateError('Formato de imagem não suportado. Usa JPG, PNG ou WebP.');
    }

    final safeName = fileName
        .toLowerCase()
        .replaceAll(RegExp(r'[^a-z0-9._-]+'), '-')
        .replaceAll(RegExp(r'^-+|-+$'), '');
    if (safeName.isEmpty) {
      throw ArgumentError.value(fileName, 'fileName', 'Nome de ficheiro inválido.');
    }

    final reference = _storage.ref(
      'creator-drafts/${user.uid}/$discoveryId/$safeName',
    );
    await reference.putData(
      bytes,
      SettableMetadata(
        contentType: contentType.toLowerCase(),
        cacheControl: 'private, max-age=0, no-store',
      ),
    );

    // Return the protected Storage path, not a permanent public download URL.
    return reference.fullPath;
  }

  Future<void> deleteCreatorDraftImage(String storagePath) async {
    final user = FirebaseAuth.instance.currentUser;
    if (user == null || !user.emailVerified) {
      throw StateError('Inicia sessão com um email confirmado para apagar imagens.');
    }
    final expectedPrefix = 'creator-drafts/${user.uid}/';
    if (!storagePath.startsWith(expectedPrefix)) {
      throw ArgumentError.value(storagePath, 'storagePath', 'O ficheiro não pertence à tua conta.');
    }
    await _storage.ref(storagePath).delete();
  }
}
