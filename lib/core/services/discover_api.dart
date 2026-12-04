import 'dart:convert';

import 'package:http/http.dart' as http;

import '../models/creation.dart';
import '../models/discover_category.dart';

class DiscoverApiException implements Exception {
  const DiscoverApiException(this.message, {this.statusCode});

  final String message;
  final int? statusCode;

  @override
  String toString() => message;
}

class DiscoverPageResult {
  const DiscoverPageResult({
    required this.items,
    required this.page,
    required this.hasMore,
  });

  final List<Creation> items;
  final int page;
  final bool hasMore;
}

class DiscoverApi {
  DiscoverApi({http.Client? client, Uri? baseUri})
    : _client = client ?? http.Client(),
      _baseUri =
          baseUri ??
          Uri.parse(
            const String.fromEnvironment(
              'DISCOVER_API_BASE',
              defaultValue: 'https://discover.nexaurenstory.com',
            ),
          );

  final http.Client _client;
  final Uri _baseUri;

  Uri _endpoint(String path, [Map<String, String>? query]) {
    final basePath = _baseUri.path.endsWith('/')
        ? _baseUri.path.substring(0, _baseUri.path.length - 1)
        : _baseUri.path;
    return _baseUri.replace(
      path: '$basePath/api/v1/discover$path',
      queryParameters: query,
    );
  }

  Future<Map<String, dynamic>> _get(Uri uri) async {
    http.Response response;
    try {
      response = await _client
          .get(uri, headers: const {'accept': 'application/json'})
          .timeout(const Duration(seconds: 15));
    } on Exception {
      throw const DiscoverApiException(
        'Não foi possível ligar ao Nexauren Discover. Verifica a ligação à internet e tenta novamente.',
      );
    }

    Map<String, dynamic> payload;
    try {
      final decoded = jsonDecode(utf8.decode(response.bodyBytes));
      if (decoded is! Map<String, dynamic>) {
        throw const FormatException('Invalid API response');
      }
      payload = decoded;
    } on FormatException {
      throw const DiscoverApiException(
        'O servidor devolveu uma resposta que não conseguimos interpretar.',
      );
    }

    if (response.statusCode < 200 || response.statusCode >= 300) {
      final code = payload['error'];
      throw DiscoverApiException(
        code is String
            ? 'O serviço Discover respondeu com um erro: $code.'
            : 'Não foi possível carregar os dados do Discover.',
        statusCode: response.statusCode,
      );
    }
    return payload;
  }

  Future<Map<String, dynamic>> _authenticatedRequest(
    String method,
    Uri uri,
    String idToken, {
    Map<String, dynamic>? body,
  }) async {
    if (idToken.trim().isEmpty) {
      throw const DiscoverApiException('A sessão expirou. Inicia sessão novamente.');
    }

    final headers = <String, String>{
      'accept': 'application/json',
      'authorization': 'Bearer $idToken',
    };

    http.Response response;
    try {
      if (method == 'POST') {
        response = await _client
            .post(
              uri,
              headers: {...headers, 'content-type': 'application/json'},
              body: jsonEncode(body ?? const <String, dynamic>{}),
            )
            .timeout(const Duration(seconds: 20));
      } else {
        response = await _client
            .get(uri, headers: headers)
            .timeout(const Duration(seconds: 20));
      }
    } on Exception {
      throw const DiscoverApiException(
        'Não foi possível sincronizar a conta. Verifica a ligação à internet e tenta novamente.',
      );
    }

    Map<String, dynamic> payload;
    try {
      final decoded = jsonDecode(utf8.decode(response.bodyBytes));
      if (decoded is! Map<String, dynamic>) {
        throw const FormatException('Invalid API response');
      }
      payload = decoded;
    } on FormatException {
      throw const DiscoverApiException(
        'O servidor devolveu uma resposta que não conseguimos interpretar.',
      );
    }

    if (response.statusCode < 200 || response.statusCode >= 300) {
      final code = payload['error'];
      throw DiscoverApiException(
        code is String
            ? 'O Discover não conseguiu concluir a operação: $code.'
            : 'Não foi possível concluir a operação da conta.',
        statusCode: response.statusCode,
      );
    }
    return payload;
  }

  /// Creates or updates the user's server-side account row in D1.
  ///
  /// The Worker validates the Firebase ID token and uses its UID as the
  /// stable account identifier. The client never writes directly to D1.
  Future<Map<String, dynamic>> syncCurrentAccount(String idToken) async {
    return _authenticatedRequest('GET', _endpoint('/me'), idToken);
  }

  Future<Map<String, dynamic>> createCreatorProfile(
    String idToken,
    Map<String, dynamic> profile,
  ) async {
    final payload = await _authenticatedRequest(
      'POST',
      _endpoint('/me/creator-profile'),
      idToken,
      body: profile,
    );
    final creatorProfile = payload['creator_profile'];
    if (creatorProfile is! Map<String, dynamic>) {
      throw const DiscoverApiException(
        'O servidor não devolveu o perfil de criador criado.',
      );
    }
    return creatorProfile;
  }

  Future<List<DiscoverCategory>> getCategories() async {
    final payload = await _get(_endpoint('/public/categories'));
    final rows = payload['categories'];
    if (rows is! List) {
      throw const DiscoverApiException(
        'A resposta de categorias está incompleta.',
      );
    }
    return rows
        .whereType<Map<String, dynamic>>()
        .map(DiscoverCategory.fromJson)
        .where((category) => category.slug.isNotEmpty && category.name.isNotEmpty)
        .toList(growable: false);
  }

  Future<DiscoverPageResult> getDiscoveries({
    String? query,
    String? category,
    String? itemType,
    String? language,
    String sort = 'newest',
    int page = 1,
    int limit = 20,
  }) async {
    final parameters = <String, String>{
      'page': page.toString(),
      'limit': limit.clamp(1, 40).toString(),
      'sort': sort,
    };
    if (query != null && query.trim().isNotEmpty) {
      parameters['q'] = query.trim();
    }
    if (category != null && category.trim().isNotEmpty) {
      parameters['category'] = category.trim();
    }
    if (itemType != null && itemType.trim().isNotEmpty) {
      parameters['type'] = itemType.trim();
    }
    if (language != null && language.trim().isNotEmpty) {
      parameters['language'] = language.trim();
    }

    final payload = await _get(
      _endpoint('/public/discoveries', parameters),
    );
    final rows = payload['items'];
    if (rows is! List) {
      throw const DiscoverApiException(
        'A resposta de descobertas está incompleta.',
      );
    }

    final items = rows
        .whereType<Map<String, dynamic>>()
        .map(Creation.fromApi)
        .toList(growable: false);

    return DiscoverPageResult(
      items: items,
      page: payload['page'] is int ? payload['page'] as int : page,
      hasMore: payload['hasMore'] == true,
    );
  }

  Future<List<Map<String, dynamic>>> getMyDiscoveries(String idToken) async {
    final payload = await _authenticatedRequest(
      'GET',
      _endpoint('/me/discoveries'),
      idToken,
    );
    final rows = payload['discoveries'];
    if (rows is! List) {
      throw const DiscoverApiException(
        'A resposta dos projetos do criador está incompleta.',
      );
    }
    return rows
        .whereType<Map<String, dynamic>>()
        .toList(growable: false);
  }

  Future<Map<String, dynamic>> createDiscoveryDraft(
    String idToken,
    Map<String, dynamic> draft,
  ) async {
    final payload = await _authenticatedRequest(
      'POST',
      _endpoint('/me/discoveries'),
      idToken,
      body: draft,
    );
    final discovery = payload['discovery'];
    if (discovery is! Map<String, dynamic>) {
      throw const DiscoverApiException(
        'O servidor não devolveu o rascunho criado.',
      );
    }
    return discovery;
  }

  Future<Map<String, dynamic>> getDiscovery(String slug) async {
    final safeSlug = slug.trim();
    final validSlug = safeSlug.isNotEmpty &&
        safeSlug.split('-').every(
          (part) => part.isNotEmpty &&
              part.codeUnits.every(
                (unit) =>
                    (unit >= 48 && unit <= 57) ||
                    (unit >= 97 && unit <= 122),
              ),
        );
    if (!validSlug) {
      throw const DiscoverApiException(
        'O endereço desta descoberta não é válido.',
      );
    }

    final payload = await _get(
      _endpoint('/public/discoveries/${Uri.encodeComponent(safeSlug)}'),
    );
    final discovery = payload['discovery'];
    if (discovery is! Map<String, dynamic>) {
      throw const DiscoverApiException(
        'Não foi possível carregar os detalhes desta descoberta.',
      );
    }
    return discovery;
  }

  void close() => _client.close();
}
