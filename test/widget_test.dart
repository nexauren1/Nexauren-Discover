import 'dart:convert';
import 'dart:ui' show Size;

import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:nexauren_discover/app.dart';
import 'package:nexauren_discover/core/services/discover_api.dart';

void main() {
  testWidgets('Discover displays an honest empty state without demo data', (tester) async {
    tester.view.physicalSize = const Size(420, 850);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    final client = MockClient((request) async {
      if (request.url.path.endsWith('/public/categories')) {
        return http.Response(
          jsonEncode({
            'categories': [
              {
                'id': 'apps',
                'slug': 'apps',
                'name_pt': 'Tecnologia e Aplicações',
                'name_en': 'Technology & Apps',
                'description_pt': 'Aplicações e ferramentas.',
                'description_en': 'Apps and tools.',
              },
            ],
          }),
          200,
          headers: {'content-type': 'application/json'},
        );
      }
      if (request.url.path.endsWith('/public/discoveries')) {
        return http.Response(
          jsonEncode({
            'items': [],
            'page': 1,
            'limit': 20,
            'total': 0,
            'hasMore': false,
          }),
          200,
          headers: {'content-type': 'application/json'},
        );
      }
      return http.Response('{"error":"not_found"}', 404);
    });

    await tester.pumpWidget(
      NexaurenDiscoverApp(
        discoverApi: DiscoverApi(
          client: client,
          baseUri: Uri.parse('https://discover.test'),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Nexauren'), findsOneWidget);
    expect(find.text('Descobertas recentes'), findsOneWidget);
    expect(find.text('Ainda não há descobertas publicadas'), findsOneWidget);
    expect(find.text('PDF Max'), findsNothing);

    await tester.tap(find.text('Criar'));
    await tester.pumpAndSettle();
    expect(find.text('Dá forma à tua próxima criação'), findsOneWidget);
  });
}
