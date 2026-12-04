import 'package:material_ui/material_ui.dart';

class Creation {
  const Creation({
    required this.id,
    required this.name,
    required this.tagline,
    required this.description,
    required this.category,
    required this.creator,
    required this.creatorHandle,
    required this.icon,
    required this.colors,
    required this.tags,
    this.featured = false,
    this.coverUrl,
  });

  final String id;
  final String name;
  final String tagline;
  final String description;
  final String category;
  final String creator;
  final String creatorHandle;
  final IconData icon;
  final List<Color> colors;
  final List<String> tags;
  final bool featured;
  final String? coverUrl;
}
