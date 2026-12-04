import 'package:flutter/material.dart' show Size;
import 'package:flutter_test/flutter_test.dart';
import 'package:nexauren_discover/app.dart';

void main() {
  testWidgets('Discover opens with featured creations', (tester) async {
    tester.view.physicalSize = const Size(900, 1200);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    await tester.pumpWidget(const NexaurenDiscoverApp());
    await tester.pumpAndSettle();

    expect(find.text('Nexauren'), findsOneWidget);
    expect(find.text('Criações em destaque'), findsOneWidget);
    expect(find.text('PDF Max'), findsWidgets);
  });
}
