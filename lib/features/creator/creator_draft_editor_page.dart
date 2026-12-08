import 'package:firebase_auth/firebase_auth.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/models/discover_category.dart';
import '../../core/services/discover_api.dart';

class CreatorDraftEditorPage extends StatefulWidget {
  const CreatorDraftEditorPage({
    super.key,
    required this.api,
    required this.user,
    required this.discoveryId,
  });

  final DiscoverApi api;
  final User user;
  final String discoveryId;

  @override
  State<CreatorDraftEditorPage> createState() => _CreatorDraftEditorPageState();
}

class _CreatorDraftEditorPageState extends State<CreatorDraftEditorPage> {
  final _formKey = GlobalKey<FormState>();
  final _title = TextEditingController();
  final _tagline = TextEditingController();
  final _shortDescription = TextEditingController();
  final _description = TextEditingController();
  final _primaryUrl = TextEditingController();
  final _tags = TextEditingController();
  final _coverUrl = TextEditingController();

  List<DiscoverCategory> _categories = const [];
  String? _categoryId;
  String _itemType = 'software';
  String _language = 'pt';
  String _pricingModel = 'not_applicable';
  bool _loading = true;
  bool _saving = false;
  String? _error;

  static const _itemTypes = <(String, String)>[
    ('software', 'Aplicação ou software'),
    ('website', 'Website'),
    ('game', 'Jogo'),
    ('education_project', 'Educação'),
    ('art_design', 'Arte e design'),
    ('music_audio', 'Música e áudio'),
    ('video_film', 'Vídeo e filme'),
    ('book_writing', 'Livro e escrita'),
    ('digital_product', 'Produto digital'),
    ('physical_product', 'Produto físico'),
    ('business_service', 'Serviço'),
    ('other', 'Outro'),
  ];

  static const _pricingOptions = <(String, String)>[
    ('not_applicable', 'Não aplicável'),
    ('free', 'Gratuito'),
    ('freemium', 'Gratuito com opções pagas'),
    ('paid', 'Pago uma vez'),
    ('subscription', 'Subscrição'),
    ('open_source', 'Código aberto'),
  ];

  String get _primaryUrlLabel {
    const labels = <String, String>{
      'software': 'Página da aplicação ou download',
      'website': 'Endereço do website',
      'game': 'Página do jogo ou link para jogar',
      'education_project': 'Página do curso ou recurso',
      'music_audio': 'Ouvir música / abrir perfil',
      'video_film': 'Ver vídeo ou canal oficial',
      'book_writing': 'Comprar ou ler o livro',
      'digital_product': 'Página do produto digital',
      'physical_product': 'Página do produto ou loja',
      'business_service': 'Página do serviço ou contacto',
      'art_design': 'Portefólio ou galeria',
    };
    return labels[_itemType] ?? 'Ligação principal do projeto';
  }

  String get _primaryUrlHint {
    const hints = <String, String>{
      'software': 'https://... página oficial ou download',
      'website': 'https://oseusite.com',
      'game': 'https://... página do jogo',
      'education_project': 'https://... curso ou material',
      'music_audio': 'https://... plataforma de música',
      'video_film': 'https://... vídeo ou canal',
      'book_writing': 'https://... página do livro',
      'digital_product': 'https://... página de compra ou acesso',
      'physical_product': 'https://... loja ou catálogo',
      'business_service': 'https://... página do serviço',
      'art_design': 'https://... portefólio',
    };
    return hints[_itemType] ?? 'https://...';
  }

  String get _primaryLinkType {
    const types = <String, String>{
      'software': 'download', 'website': 'website', 'game': 'play',
      'education_project': 'course', 'music_audio': 'listen',
      'video_film': 'watch', 'book_writing': 'read',
      'digital_product': 'purchase', 'physical_product': 'product',
      'business_service': 'service', 'art_design': 'portfolio',
    };
    return types[_itemType] ?? 'website';
  }
  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _title.dispose();
    _tagline.dispose();
    _shortDescription.dispose();
    _description.dispose();
    _primaryUrl.dispose();
    _tags.dispose();
    _coverUrl.dispose();
    super.dispose();
  }

  Future<String> _token() async {
    final token = await widget.user.getIdToken();
    if (token == null || token.isEmpty) {
      throw const DiscoverApiException('A sessão expirou. Inicia sessão novamente.');
    }
    return token;
  }

  Future<void> _load() async {
    try {
      final token = await _token();
      final results = await Future.wait([
        widget.api.getMyDiscoveryDraft(token, widget.discoveryId),
        widget.api.getCategories(),
      ]);
      final draft = results[0] as Map<String, dynamic>;
      final categories = results[1] as List<DiscoverCategory>;
      final media = draft['media'] is List ? draft['media'] as List : const [];
      final cover = media.whereType<Map>().cast<Map>().where(
        (item) => item['role'] == 'cover',
      ).firstOrNull;
      if (!mounted) return;
      setState(() {
        _categories = categories;
        _title.text = (draft['title'] as String?) ?? '';
        _tagline.text = (draft['tagline'] as String?) ?? '';
        _shortDescription.text = (draft['short_description'] as String?) ?? '';
        _description.text = (draft['description_markdown'] as String?) ?? '';
        _primaryUrl.text = (draft['primary_url'] as String?) ?? '';
        _tags.text = draft['tags'] is List
            ? (draft['tags'] as List).whereType<String>().join(', ')
            : '';
        _coverUrl.text = (cover?['url'] as String?) ?? '';
        final savedCategory = draft['category_id'] as String?;
        _categoryId = categories.any((item) => item.id == savedCategory)
            ? savedCategory
            : (categories.isEmpty ? null : categories.first.id);
        _itemType = (draft['item_type'] as String?) ?? 'other';
        _language = (draft['language_code'] as String?) ?? 'pt';
        final savedPricing = draft['pricing_model'] as String?;
        _pricingModel = _pricingOptions.any((item) => item.$1 == savedPricing)
            ? savedPricing!
            : 'not_applicable';
        _loading = false;
      });
    } catch (error) {
      if (mounted) {
        setState(() {
          _error = error.toString();
          _loading = false;
        });
      }
    }
  }

  List<String> get _tagValues => _tags.text
      .split(',')
      .map((value) => value.trim())
      .where((value) => value.isNotEmpty)
      .toSet()
      .take(5)
      .toList(growable: false);

  Map<String, dynamic> _changes() {
    final primaryUrl = _primaryUrl.text.trim();
    final coverUrl = _coverUrl.text.trim();
    final selectedCategory = _categories.where((item) => item.id == _categoryId).firstOrNull;
    return {
      'title': _title.text.trim(),
      'tagline': _tagline.text.trim(),
      'short_description': _shortDescription.text.trim(),
      'description_markdown': _description.text.trim(),
      'primary_url': primaryUrl.isEmpty ? null : primaryUrl,
      'language_code': _language,
      'pricing_model': _pricingModel,
      'item_type': _itemType,
      'category_id': _categoryId,
      'primary_category': selectedCategory?.name ?? 'Outros',
      'categories': selectedCategory == null
          ? const <Map<String, dynamic>>[]
          : [
              {
                'id': selectedCategory.id,
                'is_primary': true,
                'name_pt': selectedCategory.name,
                'name_en': selectedCategory.name,
              },
            ],
      'tags': _tagValues,
      'media': coverUrl.isEmpty
          ? const <Map<String, dynamic>>[]
          : [
              {'role': 'cover', 'url': coverUrl},
            ],
      'links': primaryUrl.isEmpty
          ? const <Map<String, dynamic>>[]
          : [
              {
                'type': _primaryLinkType,
                'label': _primaryUrlLabel,
                'url': primaryUrl,
                'position': 0,
              },
            ],
    };
  }

  Future<void> _save({bool closeAfter = false}) async {
    if (!_formKey.currentState!.validate()) return;
    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      await widget.api.updateDiscoveryDraft(
        await _token(),
        widget.discoveryId,
        _changes(),
      );
      if (!mounted) return;
      setState(() {
        _error = null;
      });
      if (closeAfter) {
        Navigator.of(context).pop(true);
      } else {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Rascunho guardado no Firestore.')),
        );
      }
    } catch (error) {
      if (mounted) setState(() => _error = error.toString());
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  Future<void> _submitForReview() async {
    if (!_formKey.currentState!.validate()) return;
    final accepted = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Enviar para revisão?'),
        content: const Text(
          'O projeto será enviado à equipa de moderação. Não ficará público automaticamente. Enquanto estiver em revisão, não poderás editar este rascunho.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(context).pop(false),
            child: const Text('Continuar a editar'),
          ),
          FilledButton(
            onPressed: () => Navigator.of(context).pop(true),
            child: const Text('Enviar para revisão'),
          ),
        ],
      ),
    );
    if (accepted != true) return;

    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      final token = await _token();
      await widget.api.updateDiscoveryDraft(token, widget.discoveryId, _changes());
      await widget.api.submitDiscoveryDraft(token, widget.discoveryId);
      if (!mounted) return;
      Navigator.of(context).pop(true);
    } catch (error) {
      if (mounted) setState(() => _error = error.toString());
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  void _showPreview() {
    final selectedCategory = _categories
        .where((item) => item.id == _categoryId)
        .firstOrNull;
    final typeLabel = _itemTypes
        .where((item) => item.$1 == _itemType)
        .firstOrNull
        ?.$2 ?? 'Projeto';
    final coverUrl = _coverUrl.text.trim();
    final coverUri = Uri.tryParse(coverUrl);
    final validCover = coverUri != null &&
        coverUri.scheme == 'https' &&
        coverUri.host.isNotEmpty;

    showDialog<void>(
      context: context,
      builder: (dialogContext) {
        final theme = Theme.of(dialogContext);
        final title = _title.text.trim();
        final tagline = _tagline.text.trim();
        final shortDescription = _shortDescription.text.trim();
        final description = _description.text.trim();
        final tags = _tagValues;

        return Dialog(
          insetPadding: const EdgeInsets.all(16),
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 620, maxHeight: 760),
            child: SingleChildScrollView(
              padding: const EdgeInsets.all(20),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      const Icon(Icons.visibility_rounded),
                      const SizedBox(width: 9),
                      Expanded(
                        child: Text(
                          'Pré-visualização da publicação',
                          style: theme.textTheme.titleLarge?.copyWith(
                            fontWeight: FontWeight.w900,
                          ),
                        ),
                      ),
                      IconButton(
                        tooltip: 'Fechar',
                        onPressed: () => Navigator.of(dialogContext).pop(),
                        icon: const Icon(Icons.close_rounded),
                      ),
                    ],
                  ),
                  const SizedBox(height: 12),
                  if (validCover)
                    ClipRRect(
                      borderRadius: BorderRadius.circular(18),
                      child: Image.network(
                        coverUrl,
                        width: double.infinity,
                        height: 190,
                        fit: BoxFit.cover,
                        errorBuilder: (_, _, _) => _previewCoverFallback(theme),
                      ),
                    )
                  else
                    _previewCoverFallback(theme),
                  const SizedBox(height: 18),
                  Text(
                    title.isEmpty ? 'Nome do teu projeto' : title,
                    style: theme.textTheme.headlineSmall?.copyWith(
                      fontWeight: FontWeight.w900,
                    ),
                  ),
                  if (tagline.isNotEmpty) ...[
                    const SizedBox(height: 5),
                    Text(tagline, style: theme.textTheme.titleMedium),
                  ],
                  const SizedBox(height: 12),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      Chip(
                        avatar: const Icon(Icons.category_outlined, size: 16),
                        label: Text(selectedCategory?.name ?? 'Sem categoria'),
                      ),
                      Chip(
                        avatar: const Icon(Icons.widgets_outlined, size: 16),
                        label: Text(typeLabel),
                      ),
                      Chip(
                        avatar: const Icon(Icons.language_rounded, size: 16),
                        label: Text(_language.toUpperCase()),
                      ),
                    ],
                  ),
                  const SizedBox(height: 12),
                  Text(
                    shortDescription.isEmpty
                        ? 'A descrição curta do teu projeto aparecerá aqui.'
                        : shortDescription,
                    style: theme.textTheme.bodyLarge?.copyWith(height: 1.55),
                  ),
                  if (tags.isNotEmpty) ...[
                    const SizedBox(height: 16),
                    Text(
                      'Etiquetas',
                      style: theme.textTheme.titleSmall?.copyWith(
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                    const SizedBox(height: 7),
                    Wrap(
                      spacing: 7,
                      runSpacing: 7,
                      children: tags.map((tag) => Chip(label: Text(tag))).toList(),
                    ),
                  ],
                  if (description.isNotEmpty) ...[
                    const SizedBox(height: 18),
                    Text(
                      'Sobre o projeto',
                      style: theme.textTheme.titleMedium?.copyWith(
                        fontWeight: FontWeight.w900,
                      ),
                    ),
                    const SizedBox(height: 7),
                    Text(description, style: theme.textTheme.bodyMedium?.copyWith(height: 1.55)),
                  ],
                  if (_primaryUrl.text.trim().isNotEmpty) ...[
                    const SizedBox(height: 18),
                    Container(
                      width: double.infinity,
                      padding: const EdgeInsets.all(13),
                      decoration: BoxDecoration(
                        color: theme.colorScheme.primaryContainer.withValues(alpha: 0.45),
                        borderRadius: BorderRadius.circular(14),
                      ),
                      child: Row(
                        children: [
                          Icon(Icons.open_in_new_rounded, color: theme.colorScheme.primary),
                          const SizedBox(width: 9),
                          Expanded(
                            child: Text(
                              _primaryUrl.text.trim(),
                              maxLines: 2,
                              overflow: TextOverflow.ellipsis,
                              style: TextStyle(
                                color: theme.colorScheme.primary,
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],
                  const SizedBox(height: 18),
                  Text(
                    'Esta é uma pré-visualização. A publicação só ficará visível depois da revisão e aprovação.',
                    style: theme.textTheme.bodySmall?.copyWith(
                      color: theme.colorScheme.onSurface.withValues(alpha: 0.65),
                      height: 1.45,
                    ),
                  ),
                ],
              ),
            ),
          ),
        );
      },
    );
  }

  Widget _previewCoverFallback(ThemeData theme) {
    return Container(
      width: double.infinity,
      height: 150,
      decoration: const BoxDecoration(
        gradient: LinearGradient(
          colors: [Color(0xFF16BDEB), Color(0xFF7445F5), Color(0xFF9B4BE8)],
        ),
      ),
      alignment: Alignment.center,
      child: const Icon(
        Icons.auto_awesome_rounded,
        color: Colors.white,
        size: 54,
      ),
    );
  }

  String? _requiredText(String? value, int min, int max, String label) {
    final text = (value ?? '').trim();
    if (text.length < min) return '$label: escreve pelo menos $min caracteres.';
    if (text.length > max) return '$label: máximo de $max caracteres.';
    return null;
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Scaffold(
      appBar: AppBar(
        title: const Text('Editar projeto'),
        actions: [
          IconButton(
            tooltip: 'Pré-visualizar',
            onPressed: _loading || _saving ? null : _showPreview,
            icon: const Icon(Icons.visibility_outlined),
          ),
          TextButton(
            onPressed: _loading || _saving ? null : () => _save(closeAfter: true),
            child: const Text('Guardar'),
          ),
        ],
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _error != null && _title.text.isEmpty
              ? Center(
                  child: Padding(
                    padding: const EdgeInsets.all(24),
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        const Icon(Icons.cloud_off_rounded, size: 42),
                        const SizedBox(height: 12),
                        Text(_error!, textAlign: TextAlign.center),
                        const SizedBox(height: 14),
                        FilledButton(onPressed: _load, child: const Text('Tentar novamente')),
                      ],
                    ),
                  ),
                )
              : Form(
                  key: _formKey,
                  child: ListView(
                    padding: const EdgeInsets.fromLTRB(20, 14, 20, 112),
                    children: [
                      Container(
                        padding: const EdgeInsets.all(18),
                        decoration: BoxDecoration(
                          gradient: const LinearGradient(
                            colors: [Color(0xFF16BDEB), Color(0xFF7445F5), Color(0xFF9B4BE8)],
                          ),
                          borderRadius: BorderRadius.circular(22),
                        ),
                        child: const Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Icon(Icons.edit_note_rounded, color: Colors.white, size: 30),
                            SizedBox(height: 9),
                            Text(
                              'Prepara uma página que ajude as pessoas a perceber o teu projeto.',
                              style: TextStyle(color: Colors.white, fontWeight: FontWeight.w800, fontSize: 18),
                            ),
                            SizedBox(height: 5),
                            Text(
                              'Os campos são guardados no Firestore. O envio para revisão não publica automaticamente.',
                              style: TextStyle(color: Colors.white70, height: 1.4),
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(height: 20),
                      TextFormField(
                        controller: _title,
                        maxLength: 80,
                        decoration: const InputDecoration(
                          labelText: 'Nome do projeto',
                          prefixIcon: Icon(Icons.title_rounded),
                        ),
                        validator: (value) => _requiredText(value, 3, 80, 'Nome'),
                      ),
                      const SizedBox(height: 12),
                      TextFormField(
                        controller: _tagline,
                        maxLength: 100,
                        decoration: const InputDecoration(
                          labelText: 'Frase de apresentação',
                          prefixIcon: Icon(Icons.short_text_rounded),
                        ),
                        validator: (value) => _requiredText(value, 5, 100, 'Frase'),
                      ),
                      const SizedBox(height: 12),
                      TextFormField(
                        controller: _shortDescription,
                        maxLength: 280,
                        minLines: 2,
                        maxLines: 4,
                        decoration: const InputDecoration(
                          labelText: 'Descrição curta',
                          alignLabelWithHint: true,
                        ),
                        validator: (value) => _requiredText(value, 20, 280, 'Descrição curta'),
                      ),
                      const SizedBox(height: 12),
                      TextFormField(
                        controller: _description,
                        minLines: 5,
                        maxLines: 10,
                        maxLength: 8000,
                        decoration: const InputDecoration(
                          labelText: 'Descrição completa',
                          alignLabelWithHint: true,
                          helperText: 'Para enviar à revisão, esta descrição deve ter pelo menos 80 caracteres.',
                        ),
                      ),
                      const SizedBox(height: 12),
                      DropdownButtonFormField<String>(
                        initialValue: _itemType,
                        decoration: const InputDecoration(labelText: 'Tipo de projeto'),
                        items: _itemTypes
                            .map((type) => DropdownMenuItem(
                                  value: type.$1,
                                  child: Text(type.$2),
                                ))
                            .toList(),
                        onChanged: _saving ? null : (value) => setState(() => _itemType = value ?? 'other'),
                      ),
                      const SizedBox(height: 12),
                      DropdownButtonFormField<String>(
                        initialValue: _pricingModel,
                        decoration: const InputDecoration(
                          labelText: 'Modelo de acesso ou preço',
                          helperText: 'Indica como as pessoas podem usar ou adquirir este projeto.',
                        ),
                        items: _pricingOptions
                            .map((option) => DropdownMenuItem(
                                  value: option.$1,
                                  child: Text(option.$2),
                                ))
                            .toList(),
                        onChanged: _saving
                            ? null
                            : (value) => setState(() => _pricingModel = value ?? 'not_applicable'),
                      ),
                      const SizedBox(height: 12),
                      DropdownButtonFormField<String>(
                        initialValue: _categoryId,
                        decoration: const InputDecoration(labelText: 'Categoria principal'),
                        items: _categories
                            .map((category) => DropdownMenuItem(
                                  value: category.id,
                                  child: Text(category.name),
                                ))
                            .toList(),
                        onChanged: _saving ? null : (value) => setState(() => _categoryId = value),
                      ),
                      const SizedBox(height: 12),
                      DropdownButtonFormField<String>(
                        initialValue: _language,
                        decoration: const InputDecoration(labelText: 'Idioma'),
                        items: const [
                          DropdownMenuItem(value: 'pt', child: Text('Português')),
                          DropdownMenuItem(value: 'en', child: Text('English')),
                          DropdownMenuItem(value: 'multi', child: Text('Multilíngue')),
                          DropdownMenuItem(value: 'other', child: Text('Outro')),
                        ],
                        onChanged: _saving ? null : (value) => setState(() => _language = value ?? 'pt'),
                      ),
                      const SizedBox(height: 12),
                      TextFormField(
                        controller: _tags,
                        decoration: const InputDecoration(
                          labelText: 'Etiquetas',
                          hintText: 'Android, Produtividade, Educação',
                          helperText: 'Separa até cinco etiquetas com vírgulas.',
                        ),
                        onChanged: (_) => setState(() {}),
                        validator: (_) => _tagValues.isEmpty
                            ? 'Adiciona pelo menos uma etiqueta.'
                            : _tagValues.length > 5
                                ? 'Usa no máximo cinco etiquetas.'
                                : null,
                      ),
                      const SizedBox(height: 12),
                      TextFormField(
                        controller: _primaryUrl,
                        keyboardType: TextInputType.url,
                        decoration: const InputDecoration(
                          labelText: _primaryUrlLabel,
                          hintText: _primaryUrlHint,
                          prefixIcon: Icon(Icons.link_rounded),
                        ),
                        validator: (value) {
                          final text = (value ?? '').trim();
                          if (text.isEmpty) {
                            return null;
                          }
                          final uri = Uri.tryParse(text);
                          if (uri == null || uri.scheme != 'https' || uri.host.isEmpty) {
                            return 'A ligação deve começar por https://';
                          }
                          return null;
                        },
                      ),
                      const SizedBox(height: 12),
                      TextFormField(
                        controller: _coverUrl,
                        keyboardType: TextInputType.url,
                        decoration: const InputDecoration(
                          labelText: 'Imagem de capa (opcional)',
                          hintText: 'https://.../imagem.webp',
                          helperText: 'Usa uma imagem HTTPS já alojada. O upload do Firebase Storage é opcional.',
                          prefixIcon: Icon(Icons.image_outlined),
                        ),
                        validator: (value) {
                          final text = (value ?? '').trim();
                          if (text.isEmpty) {
                            return null;
                          }
                          final uri = Uri.tryParse(text);
                          return uri != null && uri.scheme == 'https' && uri.host.isNotEmpty
                              ? null
                              : 'A imagem deve usar HTTPS.';
                        },
                      ),
                      if (_error != null) ...[
                        const SizedBox(height: 16),
                        Text(_error!, style: TextStyle(color: theme.colorScheme.error)),
                      ],
                    ],
                  ),
                ),
      bottomNavigationBar: _loading
          ? null
          : SafeArea(
              minimum: const EdgeInsets.fromLTRB(16, 10, 16, 12),
              child: Row(
                children: [
                  Expanded(
                    child: OutlinedButton(
                      onPressed: _saving ? null : () => _save(closeAfter: true),
                      child: const Text('Guardar rascunho'),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: FilledButton(
                      onPressed: _saving ? null : _submitForReview,
                      child: _saving
                          ? const SizedBox(
                              width: 18,
                              height: 18,
                              child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white),
                            )
                          : const Text('Enviar para revisão'),
                    ),
                  ),
                ],
              ),
            ),
    );
  }
}
