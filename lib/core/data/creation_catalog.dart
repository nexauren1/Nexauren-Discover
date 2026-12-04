import '../models/creation.dart';

String _normalizeSearchText(String value) {
  return value
      .trim()
      .toLowerCase()
      .replaceAll(RegExp('[áàâãä]'), 'a')
      .replaceAll(RegExp('[éèêë]'), 'e')
      .replaceAll(RegExp('[íìîï]'), 'i')
      .replaceAll(RegExp('[óòôõö]'), 'o')
      .replaceAll(RegExp('[úùûü]'), 'u')
      .replaceAll('ç', 'c');
}

List<Creation> searchCreations(String query, List<Creation> creations) {
  final normalized = _normalizeSearchText(query);
  if (normalized.isEmpty) return creations;

  return creations.where((creation) {
    final searchable = _normalizeSearchText([
      creation.name,
      creation.tagline,
      creation.description,
      creation.category,
      creation.creator,
      creation.creatorHandle,
      ...creation.tags,
    ].join(' '));
    return searchable.contains(normalized);
  }).toList(growable: false);
}
