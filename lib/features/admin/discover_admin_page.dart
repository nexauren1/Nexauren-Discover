import 'package:firebase_auth/firebase_auth.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/services/discover_api.dart';

class DiscoverAdminPage extends StatefulWidget {
  const DiscoverAdminPage({
    super.key,
    required this.api,
    required this.user,
  });

  final DiscoverApi api;
  final User user;

  @override
  State<DiscoverAdminPage> createState() => _DiscoverAdminPageState();
}

class _DiscoverAdminPageState extends State<DiscoverAdminPage> {
  late Future<List<Map<String, dynamic>>> _queueFuture;

  @override
  void initState() {
    super.initState();
    _queueFuture = _loadQueue();
  }

  Future<String> _token() async {
    final token = await widget.user.getIdToken(true);
    if (token == null || token.isEmpty) {
      throw const DiscoverApiException('A sessão expirou. Inicia sessão novamente.');
    }
    return token;
  }

  Future<List<Map<String, dynamic>>> _loadQueue() async {
    return widget.api.getPendingSubmissions(await _token());
  }

  Future<void> _refresh() async {
    setState(() => _queueFuture = _loadQueue());
    await _queueFuture;
  }

  Future<void> _openSubmission(Map<String, dynamic> item) async {
    final changed = await Navigator.of(context).push<bool>(
      MaterialPageRoute<bool>(
        builder: (_) => _AdminSubmissionPage(
          api: widget.api,
          user: widget.user,
          submissionId: item['id'] as String,
        ),
      ),
    );
    if (changed == true && mounted) {
      await _refresh();
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Scaffold(
      appBar: AppBar(
        title: const Text('Discover Admin'),
        actions: [
          IconButton(
            tooltip: 'Atualizar fila',
            onPressed: _refresh,
            icon: const Icon(Icons.refresh_rounded),
          ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: _refresh,
        child: FutureBuilder<List<Map<String, dynamic>>>(
          future: _queueFuture,
          builder: (context, snapshot) {
            if (snapshot.connectionState == ConnectionState.waiting) {
              return const Center(child: CircularProgressIndicator());
            }
            if (snapshot.hasError) {
              return ListView(
                padding: const EdgeInsets.all(24),
                children: [
                  const SizedBox(height: 70),
                  Icon(Icons.admin_panel_settings_outlined, size: 54, color: theme.colorScheme.error),
                  const SizedBox(height: 14),
                  Text(
                    'Não foi possível abrir a fila de revisão.',
                    textAlign: TextAlign.center,
                    style: theme.textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w900),
                  ),
                  const SizedBox(height: 8),
                  Text(snapshot.error.toString(), textAlign: TextAlign.center),
                  const SizedBox(height: 16),
                  Center(child: FilledButton(onPressed: _refresh, child: const Text('Tentar novamente'))),
                ],
              );
            }

            final submissions = snapshot.data ?? const <Map<String, dynamic>>[];
            return ListView(
              padding: const EdgeInsets.fromLTRB(20, 18, 20, 40),
              children: [
                Container(
                  padding: const EdgeInsets.all(20),
                  decoration: BoxDecoration(
                    borderRadius: BorderRadius.circular(22),
                    gradient: const LinearGradient(
                      colors: [Color(0xFF161C4E), Color(0xFF6543C6), Color(0xFF119BC0)],
                    ),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Icon(Icons.admin_panel_settings_rounded, color: Colors.white, size: 30),
                      const SizedBox(height: 12),
                      const Text(
                        'Moderação responsável.',
                        style: TextStyle(color: Colors.white, fontSize: 22, fontWeight: FontWeight.w900),
                      ),
                      const SizedBox(height: 6),
                      const Text(
                        'Apenas contas com a custom claim admin podem aceder a esta fila. Aprovar torna uma publicação pública; pedir alterações devolve o rascunho ao criador.',
                        style: TextStyle(color: Colors.white70, height: 1.45),
                      ),
                      const SizedBox(height: 16),
                      Text(
                        '${submissions.length} submissões pendentes nesta página',
                        style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w800),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 22),
                Text(
                  'Fila de revisão',
                  style: theme.textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w900),
                ),
                const SizedBox(height: 12),
                if (submissions.isEmpty)
                  Container(
                    padding: const EdgeInsets.all(24),
                    decoration: BoxDecoration(
                      color: theme.colorScheme.surface,
                      borderRadius: BorderRadius.circular(20),
                      border: Border.all(color: theme.dividerColor),
                    ),
                    child: const Column(
                      children: [
                        Icon(Icons.task_alt_rounded, size: 42),
                        SizedBox(height: 12),
                        Text('Não há submissões pendentes.', style: TextStyle(fontWeight: FontWeight.w800)),
                        SizedBox(height: 5),
                        Text('Novos projetos enviados por criadores aparecerão aqui.'),
                      ],
                    ),
                  )
                else
                  ...submissions.map((item) {
                    final title = (item['title'] as String?) ?? 'Projeto sem título';
                    final creator = (item['creator_uid'] as String?) ?? '';
                    return Container(
                      margin: const EdgeInsets.only(bottom: 10),
                      child: Material(
                        color: theme.colorScheme.surface,
                        borderRadius: BorderRadius.circular(18),
                        child: InkWell(
                          borderRadius: BorderRadius.circular(18),
                          onTap: () => _openSubmission(item),
                          child: Padding(
                            padding: const EdgeInsets.all(16),
                            child: Row(
                              children: [
                                Container(
                                  width: 44,
                                  height: 44,
                                  decoration: BoxDecoration(
                                    color: theme.colorScheme.primary.withValues(alpha: 0.1),
                                    borderRadius: BorderRadius.circular(13),
                                  ),
                                  child: Icon(Icons.pending_actions_rounded, color: theme.colorScheme.primary),
                                ),
                                const SizedBox(width: 12),
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment: CrossAxisAlignment.start,
                                    children: [
                                      Text(title, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w800)),
                                      const SizedBox(height: 4),
                                      Text(
                                        'Criador: ${creator.length > 10 ? creator.substring(0, 10) : creator} · Revisão pendente',
                                        style: theme.textTheme.bodySmall?.copyWith(color: theme.colorScheme.onSurface.withValues(alpha: 0.62)),
                                      ),
                                    ],
                                  ),
                                ),
                                const Icon(Icons.chevron_right_rounded),
                              ],
                            ),
                          ),
                        ),
                      ),
                    );
                  }),
              ],
            );
          },
        ),
      ),
    );
  }
}

class _AdminSubmissionPage extends StatefulWidget {
  const _AdminSubmissionPage({
    required this.api,
    required this.user,
    required this.submissionId,
  });

  final DiscoverApi api;
  final User user;
  final String submissionId;

  @override
  State<_AdminSubmissionPage> createState() => _AdminSubmissionPageState();
}

class _AdminSubmissionPageState extends State<_AdminSubmissionPage> {
  late Future<Map<String, dynamic>> _detailFuture;
  bool _busy = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _detailFuture = _loadDetail();
  }

  Future<Map<String, dynamic>> _loadDetail() async {
    return widget.api.getPendingSubmissionDetail(
      await _token(),
      widget.submissionId,
    );
  }

  Future<String> _token() async {
    final token = await widget.user.getIdToken(true);
    if (token == null || token.isEmpty) {
      throw const DiscoverApiException('A sessão expirou. Inicia sessão novamente.');
    }
    return token;
  }

  Future<void> _review({required bool approve}) async {
    var message = '';
    if (!approve) {
      final controller = TextEditingController();
      final result = await showDialog<String>(
        context: context,
        builder: (context) => AlertDialog(
          title: const Text('Pedir alterações'),
          content: TextField(
            controller: controller,
            minLines: 3,
            maxLines: 5,
            maxLength: 1000,
            decoration: const InputDecoration(
              labelText: 'O que precisa de ser corrigido?',
              alignLabelWithHint: true,
            ),
          ),
          actions: [
            TextButton(onPressed: () => Navigator.of(context).pop(), child: const Text('Cancelar')),
            FilledButton(
              onPressed: () => Navigator.of(context).pop(controller.text.trim()),
              child: const Text('Enviar pedido'),
            ),
          ],
        ),
      );
      if (result == null) return;
      message = result;
    } else {
      final confirmed = await showDialog<bool>(
        context: context,
        builder: (context) => AlertDialog(
          title: const Text('Aprovar publicação?'),
          content: const Text(
            'O projeto ficará público e poderá aparecer no feed e nos motores de pesquisa.',
          ),
          actions: [
            TextButton(onPressed: () => Navigator.of(context).pop(false), child: const Text('Cancelar')),
            FilledButton(onPressed: () => Navigator.of(context).pop(true), child: const Text('Aprovar e publicar')),
          ],
        ),
      );
      if (confirmed != true) return;
    }

    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await widget.api.reviewSubmission(
        await _token(),
        widget.submissionId,
        approve: approve,
        moderatorMessage: message,
      );
      if (mounted) Navigator.of(context).pop(true);
    } catch (error) {
      if (mounted) setState(() => _error = error.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Scaffold(
      appBar: AppBar(title: const Text('Rever submissão')),
      body: FutureBuilder<Map<String, dynamic>>(
        future: _detailFuture,
        builder: (context, snapshot) {
          if (snapshot.connectionState == ConnectionState.waiting) {
            return const Center(child: CircularProgressIndicator());
          }
          if (snapshot.hasError) {
            return Center(
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: Text(snapshot.error.toString(), textAlign: TextAlign.center),
              ),
            );
          }

          final data = snapshot.data ?? const <String, dynamic>{};
          final submission = data['submission'] is Map
              ? Map<String, dynamic>.from(data['submission'] as Map)
              : const <String, dynamic>{};
          final draft = data['discovery'] is Map
              ? Map<String, dynamic>.from(data['discovery'] as Map)
              : const <String, dynamic>{};
          final tags = draft['tags'] is List ? (draft['tags'] as List).join(', ') : '';
          final primaryUrl = (draft['primary_url'] as String?) ?? '';

          return ListView(
            padding: const EdgeInsets.fromLTRB(20, 18, 20, 110),
            children: [
              Text(
                (draft['title'] as String?) ?? 'Projeto sem título',
                style: theme.textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.w900),
              ),
              const SizedBox(height: 8),
              Text(
                (draft['tagline'] as String?) ?? '',
                style: theme.textTheme.titleMedium?.copyWith(color: theme.colorScheme.primary),
              ),
              const SizedBox(height: 18),
              _ReviewField(label: 'Descrição curta', value: (draft['short_description'] as String?) ?? ''),
              _ReviewField(label: 'Descrição completa', value: (draft['description_markdown'] as String?) ?? ''),
              _ReviewField(label: 'Categoria', value: (draft['primary_category'] as String?) ?? (draft['category_id'] as String?) ?? 'Não definida'),
              _ReviewField(label: 'Tipo', value: (draft['item_type'] as String?) ?? 'Outro'),
              _ReviewField(label: 'Idioma', value: (draft['language_code'] as String?) ?? 'Não indicado'),
              _ReviewField(label: 'Etiquetas', value: tags),
              _ReviewField(label: 'Ligação oficial', value: primaryUrl),
              _ReviewField(label: 'UID do criador', value: (draft['creator_uid'] as String?) ?? ''),
              _ReviewField(label: 'Submissão', value: (submission['id'] as String?) ?? ''),
              if (_error != null) ...[
                const SizedBox(height: 12),
                Text(_error!, style: TextStyle(color: theme.colorScheme.error)),
              ],
            ],
          );
        },
      ),
      bottomNavigationBar: SafeArea(
        minimum: const EdgeInsets.fromLTRB(16, 10, 16, 12),
        child: Row(
          children: [
            Expanded(
              child: OutlinedButton(
                onPressed: _busy ? null : () => _review(approve: false),
                child: const Text('Pedir alterações'),
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: FilledButton(
                onPressed: _busy ? null : () => _review(approve: true),
                child: _busy
                    ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                    : const Text('Aprovar e publicar'),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _ReviewField extends StatelessWidget {
  const _ReviewField({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      padding: const EdgeInsets.all(15),
      decoration: BoxDecoration(
        color: theme.colorScheme.surface,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: theme.dividerColor),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(label, style: theme.textTheme.labelMedium?.copyWith(color: theme.colorScheme.primary, fontWeight: FontWeight.w800)),
          const SizedBox(height: 6),
          SelectableText(value.isEmpty ? '—' : value, style: theme.textTheme.bodyMedium?.copyWith(height: 1.45)),
        ],
      ),
    );
  }
}
