import 'package:flutter/widgets.dart';
import 'package:firebase_core/firebase_core.dart';

import 'app.dart';
import 'core/services/firebase_runtime_config.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();

  var firebaseReady = false;
  final firebaseOptions = FirebaseRuntimeConfig.currentOptions;
  if (firebaseOptions != null) {
    try {
      await Firebase.initializeApp(options: firebaseOptions);
      firebaseReady = Firebase.apps.isNotEmpty;
      // Firestore persistence is enabled by default on Android. On Web the
      // SDK retains its default memory-only cache for shared-device privacy.
    } catch (_) {
      // Keep public discovery available if Firebase client configuration is
      // missing or invalid. Account actions explain how to finish setup.
      firebaseReady = false;
    }
  }

  runApp(NexaurenDiscoverApp(firebaseReady: firebaseReady));
}
