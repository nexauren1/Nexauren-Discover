import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:firebase_auth/firebase_auth.dart';

import '../models/creation.dart';
import '../models/discover_category.dart';

class DiscoverApiException implements Exception {
  const DiscoverApiException(this.message, {this.code});

  final String message;
  final String? code;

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

/// Firebase-first data access for Nexauren Discover.
///
/// Public reads are deliberately paginated and one-shot. Android Firestore
/// persistence supplies the offline cache; Web keeps the SDK's in-memory cache
/// so account data is not retained on shared computers.
class DiscoverApi {
  DiscoverApi({this._firestore});

  final FirebaseFirestore? _firestore;
  final Map<String, Map<int, DocumentSnapshot<Map<String, dynamic>>>> _pageCursors = {};

  FirebaseFirestore get _db => _firestore ?? FirebaseFirestore.instance;

  User _requireVerifiedUser([String? idToken]) {
    final user = FirebaseAuth.instance.currentUser;
    if (user == null || user.emailVerified != true) {
      throw const DiscoverApiException(
        'Inicia sessão e confirma o teu email para continuares.',
        code: 'verified_account_required',
      );
    }
    if (idToken != null && idToken.trim().isEmpty) {
      throw const DiscoverApiException(
        'A sessão expirou. Inicia sessão novamente.',
        code: 'invalid_session',
      );
    }
    return user;
  }

  static String _normalizeSearch(String value) {
    return value
        .toLowerCase()
        .replaceAll('á', 'a')
        .replaceAll('à', 'a')
        .replaceAll('â', 'a')
        .replaceAll('ã', 'a')
        .replaceAll('ä', 'a')
        .replaceAll('é', 'e')
        .replaceAll('è', 'e')
        .replaceAll('ê', 'e')
        .replaceAll('ë', 'e')
        .replaceAll('í', 'i')
        .replaceAll('ì', 'i')
        .replaceAll('î', 'i')
        .replaceAll('ï', 'i')
        .replaceAll('ó', 'o')
        .replaceAll('ò', 'o')
        .replaceAll('ô', 'o')
        .replaceAll('õ', 'o')
        .replaceAll('ö', 'o')
        .replaceAll('ú', 'u')
        .replaceAll('ù', 'u')
        .replaceAll('û', 'u')
        .replaceAll('ü', 'u')
        .replaceAll('ç', 'c')
        .replaceAll(RegExp(r'[^a-z0-9]+'), ' ')
        .trim();
  }

  static List<String> buildSearchTokens(String value) {
    final tokens = _normalizeSearch(value)
        .split(' ')
        .where((token) => token.length > 1)
        .toSet()
        .take(8)
        .toList(growable: false);
    return tokens;
  }

  static bool isValidCreatorHandle(String value) {
    return RegExp(r'^[a-z0-9](?:[a-z0-9-]{1,28}[a-z0-9])$').hasMatch(value);
  }

  static String _slugify(String value) {
    final slug = _normalizeSearch(value).replaceAll(' ', '-');
    return slug.isEmpty ? 'discovery' : slug.substring(0, slug.length.clamp(1, 48));
  }

  static Map<String, dynamic> _categoryData(
    QueryDocumentSnapshot<Map<String, dynamic>> document,
  ) {
    final data = document.data();
    final names = data['name'];
    final descriptions = data['description'];
    final nameMap = names is Map ? Map<String, dynamic>.from(names) : const <String, dynamic>{};
    final descriptionMap = descriptions is Map
        ? Map<String, dynamic>.from(descriptions)
        : const <String, dynamic>{};
    return {
      'id': document.id,
      'slug': data['slug'] ?? document.id,
      'name_pt': data['name_pt'] ?? nameMap['pt'] ?? '',
      'name_en': data['name_en'] ?? nameMap['en'] ?? '',
      'description_pt': data['description_pt'] ?? descriptionMap['pt'] ?? '',
      'description_en': data['description_en'] ?? descriptionMap['en'] ?? '',
    };
  }

  static Map<String, dynamic> _publicDiscoveryData(
    DocumentSnapshot<Map<String, dynamic>> document,
  ) {
    final data = document.data() ?? const <String, dynamic>{};
    final media = data['media'] is List ? data['media'] as List : const [];
    final cover = media.whereType<Map>().cast<Map>().where(
      (item) => item['role'] == 'cover',
    ).firstOrNull;
    return {
      'id': document.id,
      'slug': data['slug'] ?? document.id,
      'item_type': data['item_type'] ?? 'other',
      'title': data['title'] ?? '',
      'tagline': data['tagline'] ?? '',
      'short_description': data['short_description'] ?? '',
      'primary_category': data['primary_category'] ?? data['category_name'] ?? 'Outros',
      'creator_name': data['creator_name'] ?? 'Criador',
      'creator_handle': data['creator_handle'] ?? '',
      'cover_url': data['cover_url'] ?? cover?['url'],
      'is_featured': data['is_featured'] == true,
      'tags': data['tags'] is List ? data['tags'] : const <String>[],
      'favorites_count': data['favorites_count'] ?? 0,
      'comments_count': data['comments_count'] ?? 0,
    };
  }

  Future<List<DiscoverCategory>> getCategories() async {
    try {
      final snapshot = await _db
          .collection('discoverCategories')
          .where('is_active', isEqualTo: true)
          .limit(32)
          .get(const GetOptions(source: Source.serverAndCache));

      final categories = snapshot.docs
          .map(_categoryData)
          .map(DiscoverCategory.fromJson)
          .where((category) => category.slug.isNotEmpty && category.name.isNotEmpty)
          .toList(growable: false);
      return categories;
    } on FirebaseException catch (error) {
      throw DiscoverApiException(
        'Não foi possível carregar as categorias do Firebase.',
        code: error.code,
      );
    }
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
    final safeLimit = limit.clamp(1, 40);
    final searchTokens = buildSearchTokens(query ?? '');
    final cursorKey = [
      searchTokens.join(','),
      category ?? '',
      itemType ?? '',
      language ?? '',
      sort,
      safeLimit,
    ].join('|');

    try {
      Query<Map<String, dynamic>> request = _db
          .collection('discoveries')
          .where('status', isEqualTo: 'published')
          .where('visibility', isEqualTo: 'public');

      // Apply one selective server-side filter. The remaining filters are
      // applied to this bounded page locally, avoiding many costly composite
      // indexes while keeping the read size capped.
      if (searchTokens.isNotEmpty) {
        request = request.where('search_tokens', arrayContains: searchTokens.first);
      } else if (category != null && category.trim().isNotEmpty) {
        request = request.where('category_id', isEqualTo: category.trim());
      } else if (itemType != null && itemType.trim().isNotEmpty) {
        request = request.where('item_type', isEqualTo: itemType.trim());
      }

      request = sort == 'popular'
          ? request.orderBy('favorites_count', descending: true)
          : request.orderBy('published_at', descending: true);

      if (page > 1) {
        final cursor = _pageCursors[cursorKey]?[page - 1];
        if (cursor != null) request = request.startAfterDocument(cursor);
      } else {
        _pageCursors.remove(cursorKey);
      }

      final snapshot = await request.limit(safeLimit).get(
        const GetOptions(source: Source.serverAndCache),
      );
      if (snapshot.docs.isNotEmpty) {
        _pageCursors.putIfAbsent(cursorKey, () => {})[page] = snapshot.docs.last;
      }

      final normalizedQuery = _normalizeSearch(query ?? '');
      final filtered = snapshot.docs.where((document) {
        final data = document.data();
        if (category != null &&
            category.trim().isNotEmpty &&
            data['category_id'] != category.trim()) {
          return false;
        }
        if (itemType != null &&
            itemType.trim().isNotEmpty &&
            data['item_type'] != itemType.trim()) {
          return false;
        }
        if (language != null &&
            language.trim().isNotEmpty &&
            data['language_code'] != language.trim()) {
          return false;
        }
        if (normalizedQuery.isEmpty) return true;
        final searchable = _normalizeSearch([
          data['title'] ?? '',
          data['tagline'] ?? '',
          data['short_description'] ?? '',
          if (data['search_text'] is String) data['search_text'],
          if (data['tags'] is List) (data['tags'] as List).join(' '),
        ].join(' '));
        return normalizedQuery.split(' ').every(searchable.contains);
      }).toList(growable: false);

      final items = filtered
          .map(_publicDiscoveryData)
          .map(Creation.fromApi)
          .toList(growable: false);

      return DiscoverPageResult(
        items: items,
        page: page,
        hasMore: snapshot.docs.length == safeLimit,
      );
    } on FirebaseException catch (error) {
      throw DiscoverApiException(
        error.code == 'failed-precondition'
            ? 'Esta consulta precisa de um índice Firestore. Verifica firestore.indexes.json.'
            : 'Não foi possível carregar as descobertas do Firebase.',
        code: error.code,
      );
    }
  }

  Future<Map<String, dynamic>> syncCurrentAccount(String idToken) async {
    final user = _requireVerifiedUser(idToken);
    final userRef = _db.collection('discoverUsers').doc(user.uid);
    final userSnapshot = await userRef.get(const GetOptions(source: Source.serverAndCache));
    final existing = userSnapshot.data() ?? const <String, dynamic>{};

    final account = <String, dynamic>{
      'uid': user.uid,
      'email': user.email,
      'email_verified': user.emailVerified,
      'display_name': user.displayName ?? existing['display_name'] ?? '',
      'photo_url': user.photoURL ?? existing['photo_url'],
      'preferred_language': existing['preferred_language'] ?? 'pt',
      'updated_at': FieldValue.serverTimestamp(),
      if (!userSnapshot.exists) 'created_at': FieldValue.serverTimestamp(),
      'last_login_at': FieldValue.serverTimestamp(),
    };
    await userRef.set(account, SetOptions(merge: true));

    final creatorSnapshot = await _db.collection('creatorProfiles').doc(user.uid).get(
      const GetOptions(source: Source.serverAndCache),
    );
    return {
      'account': {
        'id': user.uid,
        'email': user.email,
        'email_verified': user.emailVerified,
        'display_name': user.displayName ?? existing['display_name'] ?? '',
      },
      'creator_profile': creatorSnapshot.data(),
    };
  }

  Future<Map<String, dynamic>> getCurrentAccount(String idToken) async {
    final user = _requireVerifiedUser(idToken);
    final userRef = _db.collection('discoverUsers').doc(user.uid);
    final userSnapshot = await userRef.get(
      const GetOptions(source: Source.serverAndCache),
    );
    if (!userSnapshot.exists) {
      return syncCurrentAccount(idToken);
    }

    final account = userSnapshot.data() ?? const <String, dynamic>{};
    final creatorSnapshot = await _db.collection('creatorProfiles').doc(user.uid).get(
      const GetOptions(source: Source.serverAndCache),
    );
    return {
      'account': {
        'id': user.uid,
        'email': user.email,
        'email_verified': user.emailVerified,
        'display_name': user.displayName ?? account['display_name'] ?? '',
      },
      'creator_profile': creatorSnapshot.data(),
    };
  }

  Future<Map<String, dynamic>> createCreatorProfile(
    String idToken,
    Map<String, dynamic> profile,
  ) async {
    final user = _requireVerifiedUser(idToken);
    final handle = (profile['handle'] as String? ?? '').trim().toLowerCase();
    if (!isValidCreatorHandle(handle)) {
      throw const DiscoverApiException(
        'O identificador deve ter 3–30 caracteres: letras minúsculas, números ou hífen.',
        code: 'invalid_creator_handle',
      );
    }

    final creatorRef = _db.collection('creatorProfiles').doc(user.uid);
    final handleRef = _db.collection('creatorHandles').doc(handle);

    try {
      await _db.runTransaction((transaction) async {
        final creatorSnapshot = await transaction.get(creatorRef);
        if (creatorSnapshot.exists) {
          throw const DiscoverApiException(
            'Esta conta já tem um perfil de criador.',
            code: 'creator_profile_exists',
          );
        }
        final handleSnapshot = await transaction.get(handleRef);
        if (handleSnapshot.exists) {
          throw const DiscoverApiException(
            'Este identificador já está a ser utilizado.',
            code: 'creator_handle_unavailable',
          );
        }

        transaction.set(handleRef, {
          'uid': user.uid,
          'created_at': FieldValue.serverTimestamp(),
        });
        transaction.set(creatorRef, {
          'uid': user.uid,
          'handle': handle,
          'public_name': (profile['public_name'] as String? ?? user.displayName ?? 'Creator').trim(),
          'account_kind': profile['account_kind'] ?? 'person',
          'headline': (profile['headline'] as String? ?? '').trim(),
          'biography': (profile['biography'] as String? ?? '').trim(),
          'avatar_url': user.photoURL,
          'website_url': null,
          'country_code': null,
          'region': '',
          'profile_language': profile['profile_language'] ?? 'pt',
          'visibility': profile['visibility'] ?? 'public',
          'expertise': const <String>[],
          'verification_status': 'unverified',
          'created_at': FieldValue.serverTimestamp(),
          'updated_at': FieldValue.serverTimestamp(),
        });
      });
    } on FirebaseException catch (error) {
      throw DiscoverApiException(
        'Não foi possível criar o perfil de criador no Firestore.',
        code: error.code,
      );
    }

    final result = await creatorRef.get(const GetOptions(source: Source.serverAndCache));
    return result.data() ?? const <String, dynamic>{};
  }

  Future<List<Map<String, dynamic>>> getMyDiscoveries(String idToken) async {
    final user = _requireVerifiedUser(idToken);
    try {
      final snapshot = await _db
          .collection('discoveries')
          .where('creator_uid', isEqualTo: user.uid)
          .orderBy('updated_at', descending: true)
          .limit(20)
          .get(const GetOptions(source: Source.serverAndCache));

      return snapshot.docs
          .map((document) => <String, dynamic>{
                'id': document.id,
                ...document.data(),
              })
          .toList(growable: false);
    } on FirebaseException catch (error) {
      throw DiscoverApiException(
        'Não foi possível carregar os teus projetos do Firestore.',
        code: error.code,
      );
    }
  }

  Future<Map<String, dynamic>> createDiscoveryDraft(
    String idToken,
    Map<String, dynamic> draft,
  ) async {
    final user = _requireVerifiedUser(idToken);
    final title = (draft['title'] as String? ?? '').trim();
    final tagline = (draft['tagline'] as String? ?? '').trim();
    final shortDescription = (draft['short_description'] as String? ?? '').trim();
    if (title.length < 3 || tagline.length < 5 || shortDescription.length < 20) {
      throw const DiscoverApiException(
        'Preenche o nome, a frase de apresentação e uma descrição com pelo menos 20 caracteres.',
        code: 'draft_validation_failed',
      );
    }

    final creatorSnapshot = await _db.collection('creatorProfiles').doc(user.uid).get(
      const GetOptions(source: Source.serverAndCache),
    );
    if (!creatorSnapshot.exists) {
      throw const DiscoverApiException(
        'Cria primeiro o teu perfil de criador.',
        code: 'creator_profile_required',
      );
    }

    final creator = creatorSnapshot.data() ?? const <String, dynamic>{};
    final document = _db.collection('discoveries').doc();
    final slug = '${_slugify(title)}-${document.id.substring(0, 8)}';
    final data = <String, dynamic>{
      'slug': slug,
      'creator_uid': user.uid,
      'creator_name': creator['public_name'] ?? user.displayName ?? 'Creator',
      'creator_handle': creator['handle'] ?? '',
      'item_type': draft['item_type'] ?? 'other',
      'title': title,
      'tagline': tagline,
      'short_description': shortDescription,
      'description_markdown': '',
      'primary_url': draft['primary_url'],
      'language_code': draft['language_code'] ?? 'pt',
      'pricing_model': 'not_applicable',
      'category_id': null,
      'categories': const <Map<String, dynamic>>[],
      'tags': const <String>[],
      'media': const <Map<String, dynamic>>[],
      'links': const <Map<String, dynamic>>[],
      'search_tokens': buildSearchTokens('$title $tagline $shortDescription'),
      'search_text': '$title $tagline $shortDescription',
      'status': 'draft',
      'visibility': 'private',
      'is_featured': false,
      'favorites_count': 0,
      'comments_count': 0,
      'created_at': FieldValue.serverTimestamp(),
      'updated_at': FieldValue.serverTimestamp(),
      'published_at': null,
      'submission_status': 'not_submitted',
    };

    try {
      await document.set(data);
      final created = await document.get(const GetOptions(source: Source.serverAndCache));
      return {'id': document.id, ...?created.data()};
    } on FirebaseException catch (error) {
      throw DiscoverApiException(
        'Não foi possível guardar o rascunho no Firestore.',
        code: error.code,
      );
    }
  }

  Future<Map<String, dynamic>> getMyDiscoveryDraft(
    String idToken,
    String discoveryId,
  ) async {
    final user = _requireVerifiedUser(idToken);
    final reference = _db.collection('discoveries').doc(discoveryId);
    final snapshot = await reference.get(
      const GetOptions(source: Source.serverAndCache),
    );
    final data = snapshot.data();
    if (!snapshot.exists ||
        data == null ||
        data['creator_uid'] != user.uid ||
        data['status'] != 'draft' ||
        data['submission_status'] == 'pending_review') {
      throw const DiscoverApiException(
        'Este rascunho não existe ou já não pode ser editado.',
        code: 'draft_not_found',
      );
    }
    return {'id': snapshot.id, ...data};
  }

  Future<void> updateDiscoveryDraft(
    String idToken,
    String discoveryId,
    Map<String, dynamic> changes,
  ) async {
    final user = _requireVerifiedUser(idToken);
    const allowed = <String>{
      'title',
      'tagline',
      'short_description',
      'description_markdown',
      'primary_url',
      'language_code',
      'pricing_model',
      'item_type',
      'category_id',
      'categories',
      'tags',
      'media',
      'links',
      'primary_category',
    };
    if (changes.keys.any((key) => !allowed.contains(key))) {
      throw const DiscoverApiException(
        'O rascunho contém campos que não podem ser alterados.',
        code: 'invalid_draft_fields',
      );
    }

    final reference = _db.collection('discoveries').doc(discoveryId);
    final current = await reference.get(
      const GetOptions(source: Source.serverAndCache),
    );
    final data = current.data();
    if (!current.exists ||
        data == null ||
        data['creator_uid'] != user.uid ||
        data['status'] != 'draft') {
      throw const DiscoverApiException(
        'Este rascunho não existe ou já não pode ser editado.',
        code: 'draft_not_found',
      );
    }

    final title = (changes['title'] ?? data['title'] ?? '').toString().trim();
    final tagline = (changes['tagline'] ?? data['tagline'] ?? '').toString().trim();
    final shortDescription =
        (changes['short_description'] ?? data['short_description'] ?? '').toString().trim();
    final longDescription =
        (changes['description_markdown'] ?? data['description_markdown'] ?? '').toString().trim();
    final primaryUrl =
        (changes['primary_url'] ?? data['primary_url'] ?? '').toString().trim();
    final pricingModel =
        (changes['pricing_model'] ?? data['pricing_model'] ?? 'not_applicable').toString();
    if (!const {
      'not_applicable', 'free', 'freemium', 'paid', 'subscription', 'open_source',
    }.contains(pricingModel)) {
      throw const DiscoverApiException(
        'Seleciona um modelo de acesso ou preço válido.',
        code: 'invalid_pricing_model',
      );
    }
    if (title.length < 3 || title.length > 80 ||
        tagline.length < 5 || tagline.length > 100 ||
        shortDescription.length < 20 || shortDescription.length > 280 ||
        longDescription.length > 8000) {
      throw const DiscoverApiException(
        'Confirma o nome, a frase de apresentação e a descrição curta.',
        code: 'draft_validation_failed',
      );
    }
    if (primaryUrl.isNotEmpty) {
      final uri = Uri.tryParse(primaryUrl);
      if (uri == null || uri.scheme != 'https' || uri.host.isEmpty) {
        throw const DiscoverApiException(
          'A ligação principal deve começar por https://.',
          code: 'invalid_primary_url',
        );
      }
    }

    final nextTags = changes['tags'] ?? data['tags'] ?? const <String>[];
    if (nextTags is! List ||
        nextTags.length > 5 ||
        nextTags.any((tag) => tag is! String || tag.trim().isEmpty)) {
      throw const DiscoverApiException(
        'Usa até cinco etiquetas válidas.',
        code: 'invalid_tags',
      );
    }

    final update = <String, dynamic>{
      ...changes,
      'title': title,
      'tagline': tagline,
      'short_description': shortDescription,
      'description_markdown': longDescription,
      'primary_url': primaryUrl.isEmpty ? null : primaryUrl,
      'tags': nextTags.map((tag) => (tag as String).trim()).toSet().toList(),
      'search_text': [title, tagline, shortDescription, longDescription, ...nextTags].join(' '),
      'search_tokens': buildSearchTokens(
        [title, tagline, shortDescription, longDescription, ...nextTags].join(' '),
      ),
      'updated_at': FieldValue.serverTimestamp(),
      'submission_status': data['submission_status'] ?? 'not_submitted',
    };
    await reference.update(update);
  }

  Future<void> submitDiscoveryDraft(
    String idToken,
    String discoveryId,
  ) async {
    final user = _requireVerifiedUser(idToken);
    final reference = _db.collection('discoveries').doc(discoveryId);
    final snapshot = await reference.get(
      const GetOptions(source: Source.serverAndCache),
    );
    final data = snapshot.data();
    if (!snapshot.exists ||
        data == null ||
        data['creator_uid'] != user.uid ||
        data['status'] != 'draft') {
      throw const DiscoverApiException(
        'Este rascunho não existe ou já foi enviado.',
        code: 'draft_not_submittable',
      );
    }

    final title = (data['title'] as String? ?? '').trim();
    final tagline = (data['tagline'] as String? ?? '').trim();
    final shortDescription = (data['short_description'] as String? ?? '').trim();
    final description = (data['description_markdown'] as String? ?? '').trim();
    final primaryUrl = (data['primary_url'] as String? ?? '').trim();
    final categoryId = (data['category_id'] as String? ?? '').trim();
    final tags = data['tags'] is List ? data['tags'] as List : const [];
    final url = Uri.tryParse(primaryUrl);

    if (title.length < 3 ||
        tagline.length < 5 ||
        shortDescription.length < 20 ||
        description.length < 80 ||
        url == null ||
        url.scheme != 'https' ||
        url.host.isEmpty ||
        categoryId.isEmpty ||
        tags.isEmpty) {
      throw const DiscoverApiException(
        'Para enviar para revisão, completa a descrição (80 caracteres), a ligação HTTPS, a categoria e pelo menos uma etiqueta.',
        code: 'submission_incomplete',
      );
    }

    if (data['submission_status'] == 'pending_review') {
      throw const DiscoverApiException(
        'Este projeto já está na fila de revisão.',
        code: 'submission_already_pending',
      );
    }

    final batch = _db.batch();
    final submission = _db.collection('discoverySubmissions').doc(discoveryId);
    batch.set(submission, {
      'discovery_id': discoveryId,
      'creator_uid': user.uid,
      'title': title,
      'submitted_at': FieldValue.serverTimestamp(),
      'status': 'pending_review',
      'creator_message': '',
    }, SetOptions(merge: true));
    batch.update(reference, {
      'submission_status': 'pending_review',
      'updated_at': FieldValue.serverTimestamp(),
    });
    await batch.commit();
  }

  Future<User> _requireAdminUser(String idToken) async {
    final user = _requireVerifiedUser(idToken);
    final tokenResult = await user.getIdTokenResult();
    if (tokenResult.claims?['admin'] != true) {
      throw const DiscoverApiException(
        'Esta área é reservada à equipa de moderação.',
        code: 'admin_required',
      );
    }
    return user;
  }

  Future<List<Map<String, dynamic>>> getPendingSubmissions(
    String idToken,
  ) async {
    await _requireAdminUser(idToken);
    try {
      final snapshot = await _db
          .collection('discoverySubmissions')
          .where('status', isEqualTo: 'pending_review')
          .orderBy('submitted_at')
          .limit(20)
          .get(const GetOptions(source: Source.serverAndCache));
      return snapshot.docs
          .map((document) => <String, dynamic>{
                'id': document.id,
                ...document.data(),
              })
          .toList(growable: false);
    } on FirebaseException catch (error) {
      throw DiscoverApiException(
        'Não foi possível carregar a fila de moderação.',
        code: error.code,
      );
    }
  }

  Future<Map<String, dynamic>> getPendingSubmissionDetail(
    String idToken,
    String submissionId,
  ) async {
    await _requireAdminUser(idToken);
    final submissionSnapshot = await _db
        .collection('discoverySubmissions')
        .doc(submissionId)
        .get(const GetOptions(source: Source.serverAndCache));
    final submission = submissionSnapshot.data();
    if (!submissionSnapshot.exists ||
        submission == null ||
        submission['status'] != 'pending_review') {
      throw const DiscoverApiException(
        'Esta submissão já não está pendente.',
        code: 'submission_not_pending',
      );
    }

    final discoveryId = submission['discovery_id'] as String? ?? '';
    final discoverySnapshot = await _db
        .collection('discoveries')
        .doc(discoveryId)
        .get(const GetOptions(source: Source.serverAndCache));
    final discovery = discoverySnapshot.data();
    if (!discoverySnapshot.exists || discovery == null) {
      throw const DiscoverApiException(
        'O rascunho associado a esta submissão não foi encontrado.',
        code: 'discovery_not_found',
      );
    }
    return {
      'submission': {'id': submissionSnapshot.id, ...submission},
      'discovery': {'id': discoverySnapshot.id, ...discovery},
    };
  }

  Future<void> reviewSubmission(
    String idToken,
    String submissionId, {
    required bool approve,
    String moderatorMessage = '',
  }) async {
    final reviewer = await _requireAdminUser(idToken);
    final message = moderatorMessage.trim();
    if (!approve && message.length < 5) {
      throw const DiscoverApiException(
        'Explica ao criador o que precisa de ser corrigido.',
        code: 'moderator_message_required',
      );
    }
    if (message.length > 1000) {
      throw const DiscoverApiException(
        'A mensagem de moderação não pode ultrapassar 1000 caracteres.',
        code: 'moderator_message_too_long',
      );
    }

    final submissionRef = _db
        .collection('discoverySubmissions')
        .doc(submissionId);

    await _db.runTransaction((transaction) async {
      final submissionSnapshot = await transaction.get(submissionRef);
      final submission = submissionSnapshot.data();
      if (!submissionSnapshot.exists ||
          submission == null ||
          submission['status'] != 'pending_review') {
        throw const DiscoverApiException(
          'Esta submissão já não está pendente.',
          code: 'submission_not_pending',
        );
      }

      final discoveryId = submission['discovery_id'] as String? ?? '';
      final discoveryRef = _db.collection('discoveries').doc(discoveryId);
      final discoverySnapshot = await transaction.get(discoveryRef);
      final discovery = discoverySnapshot.data();
      if (!discoverySnapshot.exists ||
          discovery == null ||
          discovery['status'] != 'draft' ||
          discovery['submission_status'] != 'pending_review') {
        throw const DiscoverApiException(
          'O rascunho já não está disponível para revisão.',
          code: 'draft_not_pending',
        );
      }

      final now = FieldValue.serverTimestamp();
      if (approve) {
        transaction.update(discoveryRef, {
          'status': 'published',
          'visibility': 'public',
          'submission_status': 'approved',
          'published_at': now,
          'updated_at': now,
          'is_featured': false,
        });
      } else {
        transaction.update(discoveryRef, {
          'submission_status': 'changes_requested',
          'updated_at': now,
        });
      }

      transaction.update(submissionRef, {
        'status': approve ? 'approved' : 'changes_requested',
        'reviewer_uid': reviewer.uid,
        'reviewed_at': now,
        'moderator_message': message,
      });
    });
  }

  Future<Map<String, dynamic>> getDiscovery(String slug) async {
    final safeSlug = slug.trim();
    if (safeSlug.isEmpty || safeSlug.length > 100) {
      throw const DiscoverApiException(
        'O endereço desta descoberta não é válido.',
        code: 'invalid_slug',
      );
    }

    try {
      final snapshot = await _db
          .collection('discoveries')
          .where('slug', isEqualTo: safeSlug)
          .where('status', isEqualTo: 'published')
          .where('visibility', isEqualTo: 'public')
          .limit(1)
          .get(const GetOptions(source: Source.serverAndCache));
      if (snapshot.docs.isEmpty) {
        throw const DiscoverApiException(
          'Esta descoberta não existe ou ainda não está publicada.',
          code: 'discovery_not_found',
        );
      }

      final document = snapshot.docs.first;
      final data = document.data();
      if (data['status'] != 'published' || data['visibility'] != 'public') {
        throw const DiscoverApiException(
          'Esta descoberta não está disponível publicamente.',
          code: 'discovery_not_found',
        );
      }

      return {
        'id': document.id,
        ...data,
        'categories': data['categories'] is List ? data['categories'] : const <Map<String, dynamic>>[],
        'tags': data['tags'] is List ? data['tags'] : const <String>[],
        'media': data['media'] is List
            ? (data['media'] as List).whereType<Map>().map((item) => {
                ...Map<String, dynamic>.from(item),
                'asset_url': item['asset_url'] ?? item['url'],
              }).toList(growable: false)
            : const <Map<String, dynamic>>[],
        'links': data['links'] is List ? data['links'] : const <Map<String, dynamic>>[],
        'ratings': data['ratings'] is Map ? data['ratings'] : const <String, dynamic>{},
      };
    } on FirebaseException catch (error) {
      throw DiscoverApiException(
        'Não foi possível carregar esta descoberta do Firestore.',
        code: error.code,
      );
    }
  }

  Future<void> toggleSavedDiscovery(String idToken, Creation creation) async {
    final user = _requireVerifiedUser(idToken);
    final reference = _db
        .collection('discoverUsers')
        .doc(user.uid)
        .collection('savedDiscoveries')
        .doc(creation.id);
    await _db.runTransaction((transaction) async {
      final current = await transaction.get(reference);
      if (current.exists) {
        transaction.delete(reference);
      } else {
        transaction.set(reference, {
          'discovery_id': creation.id,
          'slug': creation.slug,
          'title': creation.name,
          'tagline': creation.tagline,
          'short_description': creation.description,
          'primary_category': creation.category,
          'creator_name': creation.creator,
          'creator_handle': creation.creatorHandle,
          'cover_url': creation.coverUrl,
          'tags': creation.tags,
          'saved_at': FieldValue.serverTimestamp(),
        });
      }
    });
  }

  Future<List<Creation>> getMySavedDiscoveries(String idToken) async {
    final user = _requireVerifiedUser(idToken);
    final snapshot = await _db
        .collection('discoverUsers')
        .doc(user.uid)
        .collection('savedDiscoveries')
        .orderBy('saved_at', descending: true)
        .limit(40)
        .get(const GetOptions(source: Source.serverAndCache));

    return snapshot.docs
        .map((document) => <String, dynamic>{
              'id': document.data()['discovery_id'] ?? document.id,
              'slug': document.data()['slug'] ?? '',
              'title': document.data()['title'] ?? '',
              'tagline': document.data()['tagline'] ?? '',
              'short_description': document.data()['short_description'] ?? '',
              'primary_category': document.data()['primary_category'] ?? 'Outros',
              'creator_name': document.data()['creator_name'] ?? 'Criador',
              'creator_handle': document.data()['creator_handle'] ?? '',
              'cover_url': document.data()['cover_url'],
              'tags': document.data()['tags'] is List
                  ? document.data()['tags']
                  : const <String>[],
            })
        .map(Creation.fromApi)
        .toList(growable: false);
  }

  Future<Set<String>> getSavedDiscoveryIds(String idToken) async {
    final user = _requireVerifiedUser(idToken);
    final snapshot = await _db
        .collection('discoverUsers')
        .doc(user.uid)
        .collection('savedDiscoveries')
        .limit(100)
        .get(const GetOptions(source: Source.serverAndCache));
    return snapshot.docs.map((document) => document.id).toSet();
  }

  void close() {
    _pageCursors.clear();
  }
}
