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
