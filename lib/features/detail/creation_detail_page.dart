import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/models/creation.dart';
import '../../core/services/discover_api.dart';

class CreationDetailPage extends StatefulWidget {
  const CreationDetailPage({
    super.key,
    required this.creation,
    required this.api,
    required this.isSaved,
    required this.onToggleSaved,
  });

  final Creation creation;
  final DiscoverApi api;
  final bool isSaved;
  final VoidCallback onToggleSaved;

  @override
  State<CreationDetailPage> createState() => _CreationDetailPageState();
}

class _CreationDetailPageState extends State<CreationDetailPage> {
  late bool _isSaved;
  Creation? _loadedCreation;
  bool _detailsLoading = true;
  String? _detailsError;

  @override
  void initState() {
    super.initState();
    _isSaved = widget.isSaved;
    _loadDetails();
  }

  Future<void> _loadDetails() async {
    try {
      final result = await widget.api.getDiscovery(widget.creation.slug);
      if (!mounted) return;
      setState(() => _loadedCreation = Creation.fromDetail(result));
    } catch (_) {
      if (!mounted) return;
      setState(() => _detailsError = 'Alguns detalhes não puderam ser carregados.');
    } finally {
      if (mounted) setState(() => _detailsLoading = false);
    }
  }

  Future<void> _openDestination(String url) async {
    final uri = Uri.tryParse(url);
    if (uri == null || uri.scheme != 'https' || uri.host.isEmpty) return;
    final opened = await launchUrl(uri, mode: LaunchMode.externalApplication);
    if (!opened && mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Não foi possível abrir esta ligação.')),
      );
    }
  }

  void _toggleSaved() {
    setState(() => _isSaved = !_isSaved);
    widget.onToggleSaved();
  }

  @override
  Widget build(BuildContext context) {
    final creation = _loadedCreation ?? widget.creation;
    final theme = Theme.of(context);

    return Scaffold(
      appBar: AppBar(
        title: const Text('Detalhes da criação'),
        actions: [
          IconButton(
            tooltip: _isSaved ? 'Remover dos guardados' : 'Guardar criação',
            onPressed: _toggleSaved,
            icon: Icon(
              _isSaved ? Icons.bookmark_rounded : Icons.bookmark_border_rounded,
            ),
          ),
          const SizedBox(width: 8),
        ],
      ),
      body: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 980),
          child: SingleChildScrollView(
            padding: const EdgeInsets.fromLTRB(20, 12, 20, 40),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                _CreationHeader(creation: creation),
                const SizedBox(height: 22),
                Row(
                  children: [
                    Expanded(
                      child: FilledButton.icon(
                        onPressed: _toggleSaved,
                        icon: Icon(
                          _isSaved
                              ? Icons.bookmark_remove_rounded
                              : Icons.bookmark_add_rounded,
                        ),
                        label: Text(_isSaved ? 'Guardado' : 'Guardar criação'),
                        style: FilledButton.styleFrom(
                          padding: const EdgeInsets.symmetric(vertical: 15),
                        ),
                      ),
                    ),
                    const SizedBox(width: 10),
                    OutlinedButton.icon(
                      onPressed: creation.primaryUrl == null
                          ? null
                          : () => _openDestination(creation.primaryUrl!),
                      style: OutlinedButton.styleFrom(
                        padding: const EdgeInsets.symmetric(
                          vertical: 15,
                          horizontal: 16,
                        ),
                      ),
                      icon: const Icon(Icons.open_in_new_rounded),
                      label: const Text('Visitar'),
                    ),
                  ],
                ),
                const SizedBox(height: 28),
                Text(
                  'Pré-visualização',
                  style: theme.textTheme.titleLarge?.copyWith(
                    fontWeight: FontWeight.w800,
                  ),
                ),
                const SizedBox(height: 12),
                _PreviewGallery(creation: creation),
                const SizedBox(height: 28),
                if (_detailsLoading)
                  const Padding(
                    padding: EdgeInsets.only(bottom: 14),
                    child: Row(
                      children: [
                        SizedBox(width: 15, height: 15, child: CircularProgressIndicator(strokeWidth: 2)),
                        SizedBox(width: 9),
                        Text('A carregar os detalhes completos...'),
                      ],
                    ),
                  ),
                if (_detailsError != null)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 14),
                    child: Text(_detailsError!, style: theme.textTheme.bodySmall),
                  ),
                Text(
                  'Sobre esta criação',
                  style: theme.textTheme.titleLarge?.copyWith(
                    fontWeight: FontWeight.w800,
                  ),
                ),
                const SizedBox(height: 10),
                Text(
                  creation.description,
                  style: theme.textTheme.bodyLarge?.copyWith(height: 1.6),
                ),
                const SizedBox(height: 26),
                Text(
                  'O que vais encontrar',
                  style: theme.textTheme.titleLarge?.copyWith(
                    fontWeight: FontWeight.w800,
                  ),
                ),
                const SizedBox(height: 12),
                Wrap(
                  spacing: 9,
                  runSpacing: 9,
                  children: creation.tags
                      .map(
                        (tag) => Chip(
                          label: Text(tag),
                          avatar: const Icon(Icons.sell_outlined, size: 15),
                        ),
                      )
                      .toList(),
                ),
                const SizedBox(height: 26),
                _InfoPanel(creation: creation),
                if (creation.ratingCount > 0) ...[
                  const SizedBox(height: 16),
                  Row(
                    children: [
                      const Icon(Icons.star_rounded, color: Color(0xFFFFB43B)),
                      const SizedBox(width: 6),
                      Text(
                        '${creation.ratingAverage?.toStringAsFixed(1) ?? '—'} · ${creation.ratingCount} avaliações',
                        style: theme.textTheme.bodyMedium?.copyWith(fontWeight: FontWeight.w700),
                      ),
                    ],
                  ),
                ],
                const SizedBox(height: 22),
                const _CommunityPanel(),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _CreationHeader extends StatelessWidget {
  const _CreationHeader({required this.creation});

  final Creation creation;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Container(
          width: 92,
          height: 92,
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(25),
            gradient: LinearGradient(
              colors: creation.colors,
              begin: Alignment.topLeft,
              end: Alignment.bottomRight,
            ),
            boxShadow: [
              BoxShadow(
                color: creation.colors.first.withValues(alpha: 0.23),
                blurRadius: 22,
                offset: const Offset(0, 8),
              ),
            ],
          ),
          child: Icon(creation.icon, color: Colors.white, size: 48),
        ),
        const SizedBox(width: 17),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                creation.name,
                style: theme.textTheme.headlineSmall?.copyWith(
                  fontWeight: FontWeight.w900,
                ),
              ),
              const SizedBox(height: 4),
              Text(creation.tagline, style: theme.textTheme.bodyMedium),
              const SizedBox(height: 9),
              Row(
                children: [
                  CircleAvatar(
                    radius: 12,
                    backgroundColor: theme.colorScheme.primary.withValues(
                      alpha: 0.2,
                    ),
                    child: Text(
                      creation.creator.substring(0, 1).toUpperCase(),
                      style: TextStyle(
                        color: theme.colorScheme.primary,
                        fontWeight: FontWeight.w800,
                        fontSize: 11,
                      ),
                    ),
                  ),
                  const SizedBox(width: 7),
                  Text(
                    creation.creator,
                    style: theme.textTheme.labelLarge?.copyWith(
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  const SizedBox(width: 7),
                  Text(
                    creation.creatorHandle,
                    style: theme.textTheme.bodySmall?.copyWith(
                      color: theme.colorScheme.onSurface.withValues(
                        alpha: 0.58,
                      ),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 8),
              Align(
                alignment: Alignment.centerLeft,
                child: _CategoryBadge(category: creation.category),
              ),
            ],
          ),
        ),
      ],
    );
  }
}

class _CategoryBadge extends StatelessWidget {
  const _CategoryBadge({required this.category});

  final String category;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
      decoration: BoxDecoration(
        color: Theme.of(context).colorScheme.primary.withValues(alpha: 0.14),
        borderRadius: BorderRadius.circular(30),
      ),
      child: Text(
        category,
        style: TextStyle(
          color: Theme.of(context).colorScheme.primary,
          fontWeight: FontWeight.w700,
          fontSize: 11,
        ),
      ),
    );
  }
}

class _PreviewGallery extends StatelessWidget {
  const _PreviewGallery({required this.creation});

  final Creation creation;

  @override
  Widget build(BuildContext context) {
    final urls = creation.mediaUrls.isNotEmpty
        ? creation.mediaUrls
        : (creation.coverUrl == null ? const <String>[] : [creation.coverUrl!]);

    final visibleUrls = urls.take(5).toList(growable: false);

    if (visibleUrls.isEmpty) {
      return Container(
        height: 150,
        width: double.infinity,
        alignment: Alignment.center,
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(20),
          gradient: LinearGradient(colors: creation.colors),
        ),
        child: const Text(
          'O criador ainda não adicionou imagens.',
          style: TextStyle(color: Colors.white, fontWeight: FontWeight.w700),
        ),
      );
    }

    return SizedBox(
      height: 190,
      child: ListView.separated(
        scrollDirection: Axis.horizontal,
        itemCount: urls.length,
        separatorBuilder: (_, _) => const SizedBox(width: 12),
        itemBuilder: (context, index) {
          return ClipRRect(
            borderRadius: BorderRadius.circular(20),
            child: AspectRatio(
              aspectRatio: 16 / 10,
              child: Image.network(
                urls[index],
                fit: BoxFit.cover,
                errorBuilder: (context, error, stackTrace) => Container(
                  color: Theme.of(context).colorScheme.surface,
                  alignment: Alignment.center,
                  child: const Icon(Icons.broken_image_outlined, size: 34),
                ),
              ),
            ),
          );
        },
      ),
    );
  }
}

class _InfoPanel extends StatelessWidget {
  const _InfoPanel({required this.creation});

  final Creation creation;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(18),
      decoration: BoxDecoration(
        color: theme.colorScheme.surface,
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: theme.dividerColor),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'Informações',
            style: theme.textTheme.titleMedium?.copyWith(
              fontWeight: FontWeight.w800,
            ),
          ),
          const SizedBox(height: 13),
          _InfoRow(
            icon: Icons.category_outlined,
            label: 'Categoria',
            value: creation.category,
          ),
          const SizedBox(height: 11),
          _InfoRow(
            icon: Icons.person_outline_rounded,
            label: 'Criador',
            value: creation.creator,
          ),
          const SizedBox(height: 11),
          const _InfoRow(
            icon: Icons.verified_user_outlined,
            label: 'Estado',
            value: 'Pré-visualização',
          ),
        ],
      ),
    );
  }
}

class _InfoRow extends StatelessWidget {
  const _InfoRow({
    required this.icon,
    required this.label,
    required this.value,
  });

  final IconData icon;
  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Icon(icon, size: 19, color: Theme.of(context).colorScheme.secondary),
        const SizedBox(width: 10),
        Expanded(child: Text(label)),
        Text(value, style: const TextStyle(fontWeight: FontWeight.w700)),
      ],
    );
  }
}

class _CommunityPanel extends StatelessWidget {
  const _CommunityPanel();

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(20),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: theme.dividerColor),
        color: theme.colorScheme.surface,
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(
            Icons.forum_outlined,
            color: theme.colorScheme.secondary,
            size: 26,
          ),
          const SizedBox(width: 13),
          const Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'Avaliações e comentários',
                  style: TextStyle(fontWeight: FontWeight.w800),
                ),
                SizedBox(height: 5),
                Text(
                  'Ainda não existem avaliações. Quando as interações forem ativadas, serão mostradas opiniões reais da comunidade — sem números inventados.',
                  style: TextStyle(height: 1.45),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
