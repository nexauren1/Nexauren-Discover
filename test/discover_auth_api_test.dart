import 'package:flutter_test/flutter_test.dart';
import 'package:nexauren_discover/core/services/discover_api.dart';

void main() {
  group('Firebase Discover data helpers', () {
    test('search tokens remove Portuguese accents and duplicates', () {
      expect(
        DiscoverApi.buildSearchTokens('Música, música para o Futuro!'),
        ['musica', 'para', 'futuro'],
      );
    });

    test('search token generation is bounded', () {
      final result = DiscoverApi.buildSearchTokens(
        'alpha bravo charlie delta echo foxtrot golf hotel india juliet',
      );
      expect(result, hasLength(8));
    });

    test('creator handles follow the server-safe format', () {
      expect(DiscoverApi.isValidCreatorHandle('nexauren-maker'), isTrue);
      expect(DiscoverApi.isValidCreatorHandle('abc'), isTrue);
      expect(DiscoverApi.isValidCreatorHandle('xy'), isFalse);
      expect(DiscoverApi.isValidCreatorHandle('Nexauren'), isFalse);
      expect(DiscoverApi.isValidCreatorHandle('bad_handle'), isFalse);
      expect(DiscoverApi.isValidCreatorHandle('-creator-'), isFalse);
    });
  });
}
