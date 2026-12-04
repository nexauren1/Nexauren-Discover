import 'dart:async';
import 'dart:convert';

import 'package:http/http.dart' as http;
import 'package:material_ui/material_ui.dart';

import '../models/creation.dart';

abstract interface class DiscoverRepository {
  Future<List<Creation>> fetchPublicCreations();

  void close();
}

class DiscoverApiException implements Exception {
  const DiscoverApiException(this.message);

  final String message;

  @override
  String toString() => message;
}

class CloudflareDiscoverRepository implements DiscoverRepository {
  CloudflareDiscoverRepository({http.Client? client})
    : _client = client ?? http.Client(),
      _ownsClient = client == null;

  static const _configuredBaseUrl = String.fromEnvironment(
    'DISCOVER_API_BASE',
    defaultValue: 'https://discover.nexaurenstore.workers.dev',
  );

  static const _requestTimeout = Duration(seconds: 8);

  final http.Client _client;
  final bool _ownsClient;

  Uri get _discoveriesUri => Uri.parse(_configuredBaseUrl).replace(
    path: '/api/v1/discover/public/discoveries',
    queryParameters: const {
      'sort': 'featured',
      'limit': '40',
    },
  );

  @override
  Future<List<Creation>> fetchPublicCreations() async {
    final response = await _client
        .get(
          _discoveriesUri,
          headers: const {
            'accept': 'application/json',
          },
        )
        .timeout(_requestTimeout);

    if (response.statusCode != 200) {
      throw DiscoverApiException(
        'Discover API respondeu com \${response.statusCode}.',
      );
    }

    final decoded = jsonDecode(utf8.decode(response.bodyBytes));
    if (decoded is! Map<String, dynamic>) {
      throw const DiscoverApiException('Resposta inválida do Discover API.');
    }

    final rawItems = decoded['items'];
    if (rawItems is! List) {
      throw const DiscoverApiException('A lista de criações não foi encontrada.');
    }

    return rawItems
        .whereType<Map>()
        .map((item) => _creationFromJson(Map<String, dynamic>.from(item)))
        .whereType<Creation>()
        .toList(growable: false);
  }

  Creation? _creationFromJson(Map<String, dynamic> json) {
    final id = _readText(json['slug']).isNotEmpty
        ? _readText(json['slug'])
        : _readText(json['id']);
    final title = _readText(json['title']);

    if (id.isEmpty || title.isEmpty) return null;

    final itemType = _readText(json['item_type']);
    final category = _categoryFor(itemType);
    final creatorName = _readText(json['creator_name'], fallback: 'Criador');
    final handle = _readText(json['creator_handle']);
    final tagline = _readText(
      json['tagline'],
      fallback: _readText(json['short_description']),
    );
    final description = _readText(
      json['description_markdown'],
      fallback: _readText(json['short_description']),
    );
    final cover = _readText(json['cover_url']);
    final isFeatured = json['is_featured'] == true ||
        json['is_featured'] == 1 ||
        json['is_featured'] == '1';

    final style = _styleFor(itemType);

    return Creation(
      id: id,
      name: title,
      tagline: tagline,
      description: description,
      category: category,
      creator: creatorName,
      creatorHandle: handle.isEmpty ? '' : '@$handle',
      icon: style.$1,
      colors: style.$2,
      tags: _readTags(json['search_tags']),
      featured: isFeatured,
      coverUrl: cover.isEmpty ? null : cover,
    );
  }

  String _readText(dynamic value, {String fallback = ''}) {
    if (value is! String) return fallback;
    final text = value.trim();
    return text.isEmpty ? fallback : text;
  }

  List<String> _readTags(dynamic value) {
    if (value is! String || value.trim().isEmpty) return const [];
    final unique = <String>{};
    for (final part in value.split(RegExp(r'\s+'))) {
      final tag = part.trim();
      if (tag.length > 1) unique.add(tag);
      if (unique.length == 5) break;
    }
    return unique.toList(growable: false);
  }

  String _categoryFor(String type) {
    switch (type) {
      case 'software':
        return 'Aplicações';
      case 'website':
        return 'Websites';
      case 'game':
        return 'Jogos';
      case 'education_project':
        return 'Educação';
      case 'art_design':
        return 'Design';
      case 'music_audio':
        return 'Música';
      case 'video_film':
        return 'Vídeos';
      case 'book_writing':
        return 'Livros';
      case 'physical_product':
      case 'digital_product':
        return 'Produtos';
      case 'business_service':
        return 'Serviços';
      default:
        return 'Outros';
    }
  }

  (IconData, List<Color>) _styleFor(String type) {
    switch (type) {
      case 'website':
        return (
          Icons.language_rounded,
          const [Color(0xFF075BCA), Color(0xFF12BCE8)],
        );
      case 'game':
        return (
          Icons.sports_esports_rounded,
          const [Color(0xFF5431B8), Color(0xFF9C45D7)],
        );
      case 'education_project':
        return (
          Icons.school_rounded,
          const [Color(0xFF087F83), Color(0xFF19B7C8)],
        );
      case 'art_design':
        return (
          Icons.palette_rounded,
          const [Color(0xFFB33BCE), Color(0xFFEC5A92)],
        );
      case 'music_audio':
        return (
          Icons.graphic_eq_rounded,
          const [Color(0xFF1747B8), Color(0xFF713BDF)],
        );
      case 'video_film':
        return (
          Icons.play_circle_fill_rounded,
          const [Color(0xFFB33B4C), Color(0xFFEA7255)],
        );
      case 'book_writing':
        return (
          Icons.menu_book_rounded,
          const [Color(0xFF9A5B22), Color(0xFFD58A38)],
        );
      case 'physical_product':
      case 'digital_product':
        return (
          Icons.shopping_bag_rounded,
          const [Color(0xFF3157A8), Color(0xFF3297C8)],
        );
      case 'business_service':
        return (
          Icons.storefront_rounded,
          const [Color(0xFF28795C), Color(0xFF38B49A)],
        );
      case 'software':
        return (
          Icons.apps_rounded,
          const [Color(0xFF6B2EF5), Color(0xFFB33BCE)],
        );
      default:
        return (
          Icons.auto_awesome_rounded,
          const [Color(0xFF4433A8), Color(0xFF147FC3)],
        );
    }
  }

  @override
  void close() {
    if (_ownsClient) _client.close();
  }
}
