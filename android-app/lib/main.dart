import 'package:flutter/material.dart';
import 'app.dart';
import 'data/preferences.dart';
import 'state/app_controller.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(
    NocoManagerApp(
      controller: AppController(
        PreferencesRepository(const DeviceSecureStore()),
      ),
    ),
  );
}
