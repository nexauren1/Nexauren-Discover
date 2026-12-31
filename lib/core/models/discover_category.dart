class DiscoverCategory {
  const DiscoverCategory({
    required this.id,
    required this.slug,
    required this.name,
    required this.description,
  });

  final String id;
  final String slug;
  final String name;
  final String description;

  factory DiscoverCategory.fromJson(Map<String, dynamic> json) {
    return DiscoverCategory(
      id: _stringValue(json['id']),
      slug: _stringValue(json['slug']),
      name: _stringValue(json['name_pt']).isNotEmpty
          ? _stringValue(json['name_pt'])
          : _stringValue(json['name_en']),
      description: _stringValue(json['description_pt']).isNotEmpty
          ? _stringValue(json['description_pt'])
          : _stringValue(json['description_en']),
    );
  }
}

String _stringValue(Object? value) => value is String ? value.trim() : '';
