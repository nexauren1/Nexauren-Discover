import 'package:flutter_test/flutter_test.dart';
import 'package:nexauren_discover/app.dart';

void main() {
  testWidgets('Discover opens with featured creations', (tester) async {
    await tester.view.setPhysicalSize(const Size(900, 1200));
    await tester.view.setDevicePixelRatio(1);

    await tester.pumpWidget(const NexaurenDiscoverApp());
    await tester.pumpAndSettle();

    expect(find.text('Nexauren'), findsOneWidget);
    expect(find.text('Criações em destaque'), findsOneWidget);
    expect(find.text('PDF Max'), findsWidgets);
  });
}
