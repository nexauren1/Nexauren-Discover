import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:nexauren_discover/core/services/discover_api.dart';

void main() {
  group('Discover authenticated account API', () {
    test('syncCurrentAccount sends Firebase ID token to the Worker', () async {
      var called = false;
      final client = MockClient((request) async {
        called = true;
        expect(request.method, 'GET');
        expect(request.url.path, '/api/v1/discover/me');
        expect(request.headers['authorization'], 'Bearer firebase-id-token');
        return http.Response(
          jsonEncode({
            'account': {
              'id': 'firebase-uid',
              'email': 'creator@example.com',
              'email_verified': true,
              'display_name': 'Creator',
            },
            'creator_profile': null,
          }),
          200,
          headers: {'content-type': 'application/json'},
        );
      });

      final api = DiscoverApi(
        client: client,
        baseUri: Uri.parse('https://discover.test'),
      );

      final result = await api.syncCurrentAccount('firebase-id-token');

      expect(called, isTrue);
      expect(result['account'], isA<Map<String, dynamic>>());
      expect(result['creator_profile'], isNull);
    });

    test('createCreatorProfile sends creator details to the existing D1 route', () async {
      final client = MockClient((request) async {
        expect(request.method, 'POST');
        expect(request.url.path, '/api/v1/discover/me/creator-profile');
        expect(request.headers['authorization'], 'Bearer verified-token');
        expect(request.headers['content-type'], contains('application/json'));
        final body = jsonDecode(request.body) as Map<String, dynamic>;
        expect(body['handle'], 'nexauren-maker');
        expect(body['public_name'], 'Nexauren Maker');
        return http.Response(
          jsonEncode({
            'creator_profile': {
              'id': 'firebase-uid',
              'handle': 'nexauren-maker',
              'public_name': 'Nexauren Maker',
            },
          }),
          201,
          headers: {'content-type': 'application/json'},
        );
      });

      final api = DiscoverApi(
        client: client,
        baseUri: Uri.parse('https://discover.test'),
      );

      final profile = await api.createCreatorProfile(
        'verified-token',
        const {
          'handle': 'nexauren-maker',
          'public_name': 'Nexauren Maker',
          'account_kind': 'person',
        },
      );

      expect(profile['handle'], 'nexauren-maker');
    });

    test('does not send a request when the Firebase ID token is empty', () async {
      var called = false;
      final client = MockClient((request) async {
        called = true;
        return http.Response('{}', 200);
      });
      final api = DiscoverApi(
        client: client,
        baseUri: Uri.parse('https://discover.test'),
      );

      await expectLater(
        api.syncCurrentAccount('  '),
        throwsA(isA<DiscoverApiException>()),
      );
      expect(called, isFalse);
    });
  });
}
