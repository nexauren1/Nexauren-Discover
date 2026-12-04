import 'package:firebase_auth/firebase_auth.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/services/discover_api.dart';
import 'creator_draft_editor_page.dart';

class CreatorStudioPage extends StatefulWidget {
  const CreatorStudioPage({
    super.key,
    required this.api,
    required this.user,
  });

  final DiscoverApi api;
  final User user;

  @override
  State<CreatorStudioPage> createState() => _CreatorStudioPageState();
}

class _CreatorStudioPageState extends State<CreatorStudioPage> {
  late Future<List<Map<String, dynamic>>> _discoveriesFuture;
  bool _creating = false;

  @override
  void initState() {
    super.initState();
    _discoveriesFuture = _loadDiscoveries();
  }

  Future<List<Map<String, dynamic>>> _loadDiscoveries() async {
    final token = await widget.user.getIdToken();
    if (token == null || token.isEmpty) {
      throw const DiscoverApiException('A sessão expirou. Inicia sessão novamente.');
    }
    return widget.api.getMyDiscoveries(token);
  }

  Future<void> _refresh() async {
    setState(() => _discoveriesFuture = _loadDiscoveries());
    await _discoveriesFuture;
  }

  Future<void> _openDraft(Map<String, dynamic> item) async {
    final id = (item['id'] as String?) ?? '';
    if (id.isEmpty || item['status'] != 'draft') return;

    final changed = await Navigator.of(context).push<bool>(
      MaterialPageRoute<bool>(
        builder: (_) => CreatorDraftEditorPage(
          api: widget.api,
          user: widget.user,
          discoveryId: id,
        ),
      ),
    );
    if (changed == true && mounted) {
      await _refresh();
    }
  }

  Future<void> _newDraft() async {
    final draft = await showDialog<Map<String, dynamic>>(
      context: context,
      builder: (_) => const _CreateDiscoveryDraftDialog(),
    );
    if (draft == null) return;

    setState(() => _creating = true);
    try {
      final token = await widget.user.getIdToken();
      if (token == null || token.isEmpty) {
        throw const DiscoverApiException('A sessão expirou. Inicia sessão novamente.');
      }
      final created = await widget.api.createDiscoveryDraft(token, draft);
      if (!mounted) return;
      setState(() => _discoveriesFuture = _loadDiscoveries());
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Rascunho “${created['title'] ?? draft['title']}” guardado no Discover.')),
      );
    } catch (error) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Não foi possível criar o rascunho: $error')),
      );
    } finally {
      if (mounted) setState(() => _creating = false);
    }
  }

  Color _statusColor(BuildContext context, String status) {
    final scheme = Theme.of(context).colorScheme;
    switch (status) {
      case 'published':
        return const Color(0xFF16865D);
      case 'pending_review':
        return const Color(0xFFB7791F);
      case 'changes_requested':
        return scheme.error;
      default:
        return scheme.primary;
    }
  }

  String _statusLabel(String status) {
    switch (status) {
      case 'published':
        return 'Publicado';
      case 'pending_review':
        return 'Em análise';
      case 'changes_requested':
        return 'Alterações pedidas';
      case 'draft':
        return 'Rascunho';
      default:
        return status;
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Scaffold(
      appBar: AppBar(
        title: const Text('Creator Studio'),
        actions: [
          IconButton(
            tooltip: 'Atualizar projetos',
            onPressed: _creating ? null : _refresh,
            icon: const Icon(Icons.refresh_rounded),
          ),
        ],
      ),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: _creating ? null : _newDraft,
        icon: _creating
            ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
            : const Icon(Icons.add_rounded),
        label: const Text('Novo projeto'),
      ),
      body: RefreshIndicator(
        onRefresh: _refresh,
        child: FutureBuilder<List<Map<String, dynamic>>>(
          future: _discoveriesFuture,
          builder: (context, snapshot) {
            if (snapshot.connectionState == ConnectionState.waiting) {
              return const Center(child: CircularProgressIndicator());
            }
            if (snapshot.hasError) {
              return ListView(
                padding: const EdgeInsets.all(24),
                children: [
                  const SizedBox(height: 80),
                  Icon(Icons.cloud_off_rounded, size: 54, color: theme.colorScheme.error),
                  const SizedBox(height: 15),
                  Text(
                    'Não foi possível carregar os teus projetos.',
                    textAlign: TextAlign.center,
                    style: theme.textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w900),
                  ),
                  const SizedBox(height: 8),
                  Text(snapshot.error.toString(), textAlign: TextAlign.center),
                  const SizedBox(height: 18),
                  Center(child: FilledButton(onPressed: _refresh, child: const Text('Tentar novamente'))),
                ],
              );
            }

            final discoveries = snapshot.data ?? const <Map<String, dynamic>>[];
            final drafts = discoveries.where((item) => item['status'] == 'draft').length;
            final published = discoveries.where((item) => item['status'] == 'published').length;
            final pending = discoveries.where((item) => item['submission_status'] == 'pending_review' || item['status'] == 'pending_review').length;

            return ListView(
              padding: const EdgeInsets.fromLTRB(20, 16, 20, 100),
              children: [
                Container(
                  padding: const EdgeInsets.all(22),
                  decoration: BoxDecoration(
                    borderRadius: BorderRadius.circular(25),
                    gradient: const LinearGradient(
                      begin: Alignment.topLeft,
                      end: Alignment.bottomRight,
                      colors: [Color(0xFF16BDEB), Color(0xFF7445F5), Color(0xFF9B4BE8)],
                    ),
                    boxShadow: [
                      BoxShadow(
                        color: const Color(0xFF7445F5).withValues(alpha: 0.18),
                        blurRadius: 25,
                        offset: const Offset(0, 10),
                      ),
                    ],
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Icon(Icons.auto_awesome_rounded, color: Colors.white, size: 32),
                      const SizedBox(height: 16),
                      const Text(
                        'O teu espaço de criação.',
                        style: TextStyle(color: Colors.white, fontSize: 24, fontWeight: FontWeight.w900),
                      ),
                      const SizedBox(height: 7),
                      const Text(
                        'Organiza os teus projetos e prepara novas descobertas para a comunidade.',
                        style: TextStyle(color: Colors.white, height: 1.45),
                      ),
                      const SizedBox(height: 20),
                      Row(
                        children: [
                          _StudioMetric(value: discoveries.length.toString(), label: 'Projetos'),
                          const SizedBox(width: 20),
                          _StudioMetric(value: drafts.toString(), label: 'Rascunhos'),
                          const SizedBox(width: 20),
                          _StudioMetric(value: pending.toString(), label: 'Em análise'),
                          const SizedBox(width: 20),
                          _StudioMetric(value: published.toString(), label: 'Publicados'),
                        ],
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 25),
                Row(
                  children: [
                    Expanded(
                      child: Text(
                        'Os teus projetos',
                        style: theme.textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w900),
                      ),
                    ),
                    Text(
                      '${discoveries.length}',
                      style: theme.textTheme.labelLarge?.copyWith(color: theme.colorScheme.primary, fontWeight: FontWeight.w800),
                    ),
                  ],
                ),
                const SizedBox(height: 12),
                if (discoveries.isEmpty)
                  Container(
                    padding: const EdgeInsets.all(24),
                    decoration: BoxDecoration(
                      color: theme.colorScheme.surface,
                      borderRadius: BorderRadius.circular(22),
                      border: Border.all(color: theme.dividerColor),
                    ),
                    child: Column(
                      children: [
                        Container(
                          width: 62,
                          height: 62,
                          decoration: BoxDecoration(
                            color: theme.colorScheme.primary.withValues(alpha: 0.1),
                            borderRadius: BorderRadius.circular(18),
                          ),
                          child: Icon(Icons.rocket_launch_outlined, color: theme.colorScheme.primary, size: 30),
                        ),
                        const SizedBox(height: 14),
                        Text(
                          'O teu primeiro projeto começa aqui.',
                          style: theme.textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w800),
                          textAlign: TextAlign.center,
                        ),
                        const SizedBox(height: 7),
                        Text(
                          'Cria um rascunho e guarda-o na tua conta. Podes completar a apresentação antes de o enviar para análise.',
                          textAlign: TextAlign.center,
                          style: theme.textTheme.bodyMedium?.copyWith(color: theme.colorScheme.onSurface.withValues(alpha: 0.65)),
                        ),
                        const SizedBox(height: 16),
                        OutlinedButton.icon(
                          onPressed: _creating ? null : _newDraft,
                          icon: const Icon(Icons.add_rounded),
                          label: const Text('Criar primeiro rascunho'),
                        ),
                      ],
                    ),
                  )
                else
                  ...discoveries.map((item) {
                    final rawStatus = (item['status'] as String?) ?? 'draft';
                    final submissionStatus = item['submission_status'];
                    final status = submissionStatus == 'pending_review' ||
                            submissionStatus == 'changes_requested'
                        ? submissionStatus as String
                        : rawStatus;
                    final title = (item['title'] as String?) ?? 'Projeto sem título';
                    final tagline = (item['tagline'] as String?) ?? '';
                    final type = (item['item_type'] as String?) ?? 'other';
                    return Material(
                      color: theme.colorScheme.surface,
                      borderRadius: BorderRadius.circular(19),
                      child: InkWell(
                        borderRadius: BorderRadius.circular(19),
                        onTap: status == 'draft' || status == 'changes_requested'
                            ? () => _openDraft(item)
                            : null,
                        child: Container(
                          margin: const EdgeInsets.only(bottom: 11),
                          padding: const EdgeInsets.all(16),
                          decoration: BoxDecoration(
                            borderRadius: BorderRadius.circular(19),
                            border: Border.all(color: theme.dividerColor),
                          ),
                          child: Row(
                        children: [
                          Container(
                            width: 48,
                            height: 48,
                            decoration: BoxDecoration(
                              color: theme.colorScheme.primary.withValues(alpha: 0.1),
                              borderRadius: BorderRadius.circular(15),
                            ),
                            child: Icon(
                              type == 'website' ? Icons.language_rounded : type == 'game' ? Icons.sports_esports_rounded : Icons.apps_rounded,
                              color: theme.colorScheme.primary,
                            ),
                          ),
                          const SizedBox(width: 13),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(title, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w800)),
                                if (tagline.isNotEmpty) ...[
                                  const SizedBox(height: 3),
                                  Text(tagline, maxLines: 2, overflow: TextOverflow.ellipsis, style: theme.textTheme.bodySmall?.copyWith(color: theme.colorScheme.onSurface.withValues(alpha: 0.62))),
                                ],
                                const SizedBox(height: 7),
                                Container(
                                  padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 4),
                                  decoration: BoxDecoration(
                                    color: _statusColor(context, status).withValues(alpha: 0.1),
                                    borderRadius: BorderRadius.circular(30),
                                  ),
                                  child: Text(
                                    _statusLabel(status),
                                    style: TextStyle(color: _statusColor(context, status), fontSize: 11, fontWeight: FontWeight.w800),
                                  ),
                                ),
                              ],
                            ),
                          ),
                            Icon(
                              rawStatus == 'draft'
                                  ? Icons.chevron_right_rounded
                                  : Icons.check_circle_outline_rounded,
                            ),
                          ],
                          ),
                        ),
                      ),
                    );
                  }),
                const SizedBox(height: 18),
                Text(
                  'Os rascunhos ficam no Firestore. Abre um rascunho para editar a descrição, categoria, etiquetas e ligações. O envio passa por revisão e não publica automaticamente. As imagens podem usar uma ligação HTTPS; o upload do Storage fica opcional enquanto não houver configuração de faturação.',
                  style: theme.textTheme.bodySmall?.copyWith(
                    color: theme.colorScheme.onSurface.withValues(alpha: 0.55),
                    height: 1.4,
                  ),
                ),
              ],
            );
          },
        ),
      ),
    );
  }
}

class _StudioMetric extends StatelessWidget {
  const _StudioMetric({required this.value, required this.label});

  final String value;
  final String label;

  @override
  Widget build(BuildContext context) {
    return Expanded(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(value, style: const TextStyle(color: Colors.white, fontSize: 21, fontWeight: FontWeight.w900)),
          Text(label, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: Colors.white70, fontSize: 10)),
        ],
      ),
    );
  }
}

class _CreateDiscoveryDraftDialog extends StatefulWidget {
  const _CreateDiscoveryDraftDialog();

  @override
  State<_CreateDiscoveryDraftDialog> createState() => _CreateDiscoveryDraftDialogState();
}

class _CreateDiscoveryDraftDialogState extends State<_CreateDiscoveryDraftDialog> {
  final _formKey = GlobalKey<FormState>();
  final _title = TextEditingController();
  final _tagline = TextEditingController();
  final _description = TextEditingController();
  final _url = TextEditingController();
  String _itemType = 'software';
  String _language = 'pt';

  @override
  void dispose() {
    _title.dispose();
    _tagline.dispose();
    _description.dispose();
    _url.dispose();
    super.dispose();
  }

  void _save() {
    if (!_formKey.currentState!.validate()) return;
    final url = _url.text.trim();
    if (url.isNotEmpty && !url.startsWith('https://')) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('A ligação deve começar por https://')),
      );
      return;
    }
    Navigator.of(context).pop({
      'title': _title.text.trim(),
      'tagline': _tagline.text.trim(),
      'short_description': _description.text.trim(),
      'item_type': _itemType,
      'language_code': _language,
      if (url.isNotEmpty) 'primary_url': url,
    });
  }

  @override
  Widget build(BuildContext context) {
    final types = const <(String, String)>[
      ('software', 'Aplicação ou software'),
      ('website', 'Website'),
      ('game', 'Jogo'),
      ('education_project', 'Educação'),
      ('art_design', 'Arte e design'),
      ('music_audio', 'Música e áudio'),
      ('video_film', 'Vídeo e filme'),
      ('book_writing', 'Livro e escrita'),
      ('digital_product', 'Produto digital'),
      ('business_service', 'Serviço'),
      ('other', 'Outro'),
    ];
    return AlertDialog(
      title: const Text('Novo rascunho'),
      content: SizedBox(
        width: 520,
        child: SingleChildScrollView(
          child: Form(
            key: _formKey,
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                TextFormField(
                  controller: _title,
                  maxLength: 80,
                  decoration: const InputDecoration(labelText: 'Nome do projeto'),
                  validator: (value) => (value ?? '').trim().length < 3 ? 'Escreve pelo menos 3 caracteres.' : null,
                ),
                const SizedBox(height: 10),
                TextFormField(
                  controller: _tagline,
                  maxLength: 100,
                  decoration: const InputDecoration(labelText: 'Frase de apresentação'),
                  validator: (value) => (value ?? '').trim().length < 5 ? 'Escreve pelo menos 5 caracteres.' : null,
                ),
                const SizedBox(height: 10),
                TextFormField(
                  controller: _description,
                  maxLength: 280,
                  minLines: 2,
                  maxLines: 3,
                  decoration: const InputDecoration(labelText: 'Descrição curta'),
                  validator: (value) => (value ?? '').trim().length < 20 ? 'Escreve pelo menos 20 caracteres.' : null,
                ),
                const SizedBox(height: 10),
                DropdownButtonFormField<String>(
                  initialValue: _itemType,
                  decoration: const InputDecoration(labelText: 'Tipo de projeto'),
                  items: types.map((type) => DropdownMenuItem(value: type.$1, child: Text(type.$2))).toList(),
                  onChanged: (value) => setState(() => _itemType = value ?? 'other'),
                ),
                const SizedBox(height: 10),
                DropdownButtonFormField<String>(
                  initialValue: _language,
                  decoration: const InputDecoration(labelText: 'Idioma do projeto'),
                  items: const [
                    DropdownMenuItem(value: 'pt', child: Text('Português')),
                    DropdownMenuItem(value: 'en', child: Text('English')),
                    DropdownMenuItem(value: 'multi', child: Text('Multilíngue')),
                    DropdownMenuItem(value: 'other', child: Text('Outro')),
                  ],
                  onChanged: (value) => setState(() => _language = value ?? 'pt'),
                ),
                const SizedBox(height: 10),
                TextFormField(
                  controller: _url,
                  keyboardType: TextInputType.url,
                  decoration: const InputDecoration(labelText: 'Website principal (opcional)', hintText: 'https://exemplo.com'),
                ),
              ],
            ),
          ),
        ),
      ),
      actions: [
        TextButton(onPressed: () => Navigator.of(context).pop(), child: const Text('Cancelar')),
        FilledButton.icon(
          onPressed: _save,
          icon: const Icon(Icons.save_outlined),
          label: const Text('Guardar rascunho'),
        ),
      ],
    );
  }
}
