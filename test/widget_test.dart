import 'dart:ui' show Size;

import 'package:flutter_test/flutter_test.dart';
import 'package:nexauren_discover/app.dart';
import 'package:nexauren_discover/core/models/discover_category.dart';
import 'package:nexauren_discover/core/services/discover_api.dart';

class _FakeDiscoverApi extends DiscoverApi {
  @override
  Future<List<DiscoverCategory>> getCategories() async {
    return const [
      DiscoverCategory(
        id: 'apps',
        slug: 'apps',
        name: 'Tecnologia e Aplicações',
        description: 'Aplicações e ferramentas.',
      ),
    ];
  }

  @override
  Future<DiscoverPageResult> getDiscoveries({
    String? query,
    String? category,
    String? itemType,
    String? language,
    String sort = 'newest',
    int page = 1,
    int limit = 20,
  }) async {
    return DiscoverPageResult(
      items: const [],
      page: page,
      hasMore: false,
    );
  }

  @override
  void close() {}
}

void main() {
  testWidgets('Discover displays an honest empty state without demo data', (tester) async {
    tester.view.physicalSize = const Size(420, 850);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    await tester.pumpWidget(
      NexaurenDiscoverApp(
        discoverApi: _FakeDiscoverApi(),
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
