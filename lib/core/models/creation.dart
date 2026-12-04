import 'package:material_ui/material_ui.dart';

class Creation {
  const Creation({
    required this.id,
    required this.slug,
    required this.name,
    required this.tagline,
    required this.description,
    required this.category,
    required this.creator,
    required this.creatorHandle,
    required this.icon,
    required this.colors,
    required this.tags,
    this.coverUrl,
    this.featured = false,
  });

  final String id;
  final String slug;
  final String name;
  final String tagline;
  final String description;
  final String category;
  final String creator;
  final String creatorHandle;
  final IconData icon;
  final List<Color> colors;
  final List<String> tags;
  final String? coverUrl;
  final bool featured;

  factory Creation.fromApi(Map<String, dynamic> json) {
    final itemType = _readString(json['item_type']).toLowerCase();
    final category = _readString(json['primary_category']).isNotEmpty
        ? _readString(json['primary_category'])
        : 'Outros';
    final title = _readString(json['title']);
    final tagline = _readString(json['tagline']);
    final shortDescription = _readString(json['short_description']);

    return Creation(
      id: _readString(json['id']),
      slug: _readString(json['slug']),
      name: title.isEmpty ? 'Criação sem título' : title,
      tagline: tagline.isEmpty ? shortDescription : tagline,
      description: shortDescription.isEmpty ? tagline : shortDescription,
      category: category,
      creator: _readString(json['creator_name']).isEmpty
          ? 'Criador'
          : _readString(json['creator_name']),
      creatorHandle: _readString(json['creator_handle']).isEmpty
          ? ''
          : '@${_readString(json['creator_handle'])}',
      icon: _iconFor(itemType, category),
      colors: _colorsFor(itemType, category),
      tags: _readStringList(json['tags']),
      coverUrl: _readOptionalString(json['cover_url']),
      featured: json['is_featured'] == true,
    );
  }
}

String _readString(Object? value) => value is String ? value.trim() : '';

String? _readOptionalString(Object? value) {
  final result = _readString(value);
  return result.isEmpty ? null : result;
}

List<String> _readStringList(Object? value) {
  if (value is! List) return const [];
  return value.whereType<String>().map((item) => item.trim()).where((item) => item.isNotEmpty).toList();
}

IconData _iconFor(String type, String category) {
  if (type == 'software') return Icons.apps_rounded;
  if (type == 'website') return Icons.language_rounded;
  if (type == 'game') return Icons.sports_esports_rounded;
  if (type == 'music_audio') return Icons.graphic_eq_rounded;
  if (type == 'art_design') return Icons.palette_rounded;
  if (type == 'book_writing') return Icons.menu_book_rounded;
  if (type == 'video_film') return Icons.play_circle_outline_rounded;
  if (type == 'education_project') return Icons.school_rounded;
  if (type == 'physical_product' || type == 'digital_product') {
    return Icons.shopping_bag_rounded;
  }
  if (type == 'business_service') return Icons.storefront_rounded;

  final normalized = category.toLowerCase();
  if (normalized.contains('music') || normalized.contains('música')) {
    return Icons.graphic_eq_rounded;
  }
  if (normalized.contains('education') || normalized.contains('educa')) {
    return Icons.school_rounded;
  }
  if (normalized.contains('game') || normalized.contains('jogo')) {
    return Icons.sports_esports_rounded;
  }
  return Icons.auto_awesome_rounded;
}

List<Color> _colorsFor(String type, String category) {
  final normalized = '$type $category'.toLowerCase();
  if (normalized.contains('music') || normalized.contains('música')) {
    return const [Color(0xFF1856B8), Color(0xFF7546E8)];
  }
  if (normalized.contains('education') || normalized.contains('educa')) {
    return const [Color(0xFF087E82), Color(0xFF18B9C4)];
  }
  if (normalized.contains('game') || normalized.contains('jogo')) {
    return const [Color(0xFF6A35D4), Color(0xFFE34BAA)];
  }
  if (normalized.contains('art') || normalized.contains('design')) {
    return const [Color(0xFFB33BCE), Color(0xFFEC5A92)];
  }
  if (normalized.contains('business') || normalized.contains('product')) {
    return const [Color(0xFF087FAD), Color(0xFF18C8F5)];
  }
  return const [Color(0xFF2637A5), Color(0xFF8845E8)];
}
