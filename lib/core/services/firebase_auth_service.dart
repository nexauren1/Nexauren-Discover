import 'package:firebase_auth/firebase_auth.dart';
import 'package:google_sign_in/google_sign_in.dart';
import 'package:flutter/foundation.dart';

import 'firebase_runtime_config.dart';

class DiscoverAuthService {
  DiscoverAuthService({FirebaseAuth? auth}) : _auth = auth ?? FirebaseAuth.instance;

  final FirebaseAuth _auth;
  static Future<void>? _googleInitialization;

  Stream<User?> get authStateChanges => _auth.authStateChanges();
  User? get currentUser => _auth.currentUser;

  Future<UserCredential> signInWithEmail({
    required String email,
    required String password,
  }) {
    return _auth.signInWithEmailAndPassword(
      email: email.trim(),
      password: password,
    );
  }

  Future<UserCredential> createAccount({
    required String email,
    required String password,
  }) {
    return _auth.createUserWithEmailAndPassword(
      email: email.trim(),
      password: password,
    );
  }

  Future<void> sendPasswordReset(String email) {
    return _auth.sendPasswordResetEmail(email: email.trim());
  }

  Future<void> resendVerification(User user) {
    return user.sendEmailVerification();
  }

  Future<User> reloadCurrentUser() async {
    final user = _auth.currentUser;
    if (user == null) {\n      throw StateError('Nenhuma sessão Firebase ativa.');\n    }
    await user.reload();
    final refreshed = _auth.currentUser;
    if (refreshed == null) {\n      throw StateError('A sessão terminou. Inicia sessão novamente.');\n    }
    return refreshed;
  }

  Future<UserCredential> signInWithGoogle() async {
    if (kIsWeb) {
      final provider = GoogleAuthProvider()
        ..setCustomParameters({'prompt': 'select_account'});
      return _auth.signInWithPopup(provider);
    }

    if (!FirebaseRuntimeConfig.hasGoogleAndroidConfiguration) {
      throw StateError(
        'Falta configurar GOOGLE_WEB_CLIENT_ID para o início de sessão Google no Android.',
      );
    }

    _googleInitialization ??= GoogleSignIn.instance.initialize(
      serverClientId: FirebaseRuntimeConfig.googleWebClientId,
    );
    await _googleInitialization;

    final googleAccount = await GoogleSignIn.instance.authenticate();
    final googleAuthentication = googleAccount.authentication;
    final idToken = googleAuthentication.idToken;
    if (idToken == null || idToken.isEmpty) {
      throw StateError('O Google não devolveu um ID token válido.');
    }

    final credential = GoogleAuthProvider.credential(idToken: idToken);
    return _auth.signInWithCredential(credential);
  }

  Future<void> signOut() => _auth.signOut();
}
