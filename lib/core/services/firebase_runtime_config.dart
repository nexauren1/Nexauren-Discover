import 'package:firebase_core/firebase_core.dart';
import 'package:flutter/foundation.dart';

/// Public Firebase client configuration supplied at build time.
///
/// Firebase client values are not Admin credentials. Never place service
/// account JSON, Cloudflare tokens or private API keys in this configuration.
abstract final class FirebaseRuntimeConfig {
  static const projectId = String.fromEnvironment(
    'FIREBASE_PROJECT_ID',
    defaultValue: 'studio-5739835328-3b0c7',
  );

  static const apiKey = String.fromEnvironment('FIREBASE_API_KEY');
  static const messagingSenderId =
      String.fromEnvironment('FIREBASE_MESSAGING_SENDER_ID');
  static const androidAppId = String.fromEnvironment('FIREBASE_ANDROID_APP_ID');
  static const webAppId = String.fromEnvironment('FIREBASE_WEB_APP_ID');
  static const googleWebClientId =
      String.fromEnvironment('GOOGLE_WEB_CLIENT_ID');
  static const _configuredAuthDomain =
      String.fromEnvironment('FIREBASE_AUTH_DOMAIN');
  static String get authDomain => _configuredAuthDomain.isEmpty
      ? 'studio-5739835328-3b0c7.firebaseapp.com'
      : _configuredAuthDomain;
  static const storageBucket = String.fromEnvironment('FIREBASE_STORAGE_BUCKET');

  static bool get isConfigured {
    if (apiKey.isEmpty || messagingSenderId.isEmpty || projectId.isEmpty) {
      return false;
    }
    if (kIsWeb) return webAppId.isNotEmpty;
    if (defaultTargetPlatform == TargetPlatform.android) {
      return androidAppId.isNotEmpty;
    }
    return false;
  }

  static bool get hasGoogleAndroidConfiguration =>
      googleWebClientId.isNotEmpty;

  static FirebaseOptions? get currentOptions {
    if (!isConfigured) return null;

    final appId = kIsWeb ? webAppId : androidAppId;
    return FirebaseOptions(
      apiKey: apiKey,
      appId: appId,
      messagingSenderId: messagingSenderId,
      projectId: projectId,
      authDomain: kIsWeb ? authDomain : null,
      storageBucket: storageBucket.isEmpty ? null : storageBucket,
    );
  }

  static String get missingConfigurationMessage {
    final platformAppId = kIsWeb ? 'FIREBASE_WEB_APP_ID' : 'FIREBASE_ANDROID_APP_ID';
    final required = <String>[
      'FIREBASE_API_KEY',
      'FIREBASE_MESSAGING_SENDER_ID',
      'FIREBASE_PROJECT_ID',
      platformAppId,
    ];
    return 'Configuração Firebase incompleta. Faltam: ${required.join(', ')}.';
  }
}
