import 'package:material_ui/material_ui.dart';

import '../../core/models/creation.dart';

class DiscoverPage extends StatelessWidget {
  const DiscoverPage({
    super.key,
    required this.activeCategory,
    required this.categories,
    required this.creations,
    required this.isLoading,
    required this.isLoadingMore,
    required this.hasMore,
    required this.errorMessage,
    required this.onRetry,
    required this.onLoadMore,
    required this.onSelectCategory,
    required this.onOpenCreation,
    required this.onSearch,
    required this.onToggleTheme,
    required this.isDark,
    required this.dataSaver,
    required this.onToggleDataSaver,
  });

  final String activeCategory;
  final List<String> categories;
  final List<Creation> creations;
  final bool isLoading;
  final bool isLoadingMore;
  final bool hasMore;
  final String? errorMessage;
  final VoidCallback onRetry;
  final VoidCallback onLoadMore;
  final ValueChanged<String> onSelectCategory;
  final ValueChanged<Creation> onOpenCreation;
  final VoidCallback onSearch;
  final VoidCallback onToggleTheme;
  final bool isDark;
  final bool dataSaver;
  final VoidCallback onToggleDataSaver;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return SafeArea(
      child: LayoutBuilder(
        builder: (context, constraints) {
          final wide = constraints.maxWidth > 760;
          return Align(
            alignment: Alignment.topCenter,
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 1320),
              child: SingleChildScrollView(
                padding: EdgeInsets.fromLTRB(
                  wide ? 30 : 18,
                  18,
                  wide ? 30 : 18,
                  34,
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    _TopBar(
                      wide: wide,
                      onSearch: onSearch,
                      onToggleTheme: onToggleTheme,
                      isDark: isDark,
                      dataSaver: dataSaver,
                      onToggleDataSaver: onToggleDataSaver,
                    ),
                    const SizedBox(height: 22),
                    _HeroBanner(onExplore: () => onSelectCategory('Todos')),
                    const SizedBox(height: 22),
                    _CategoryStrip(
                      categories: categories,
                      selected: activeCategory,
                      onSelected: onSelectCategory,
                    ),
                    const SizedBox(height: 28),
                    _SectionHeading(
                      title: activeCategory == 'Todos'
                          ? 'Descobertas recentes'
                          : 'A explorar: $activeCategory',
                      subtitle: dataSaver
                          ? 'Modo de poupança ativo · as capas só carregam ao abrir um projeto'
                          : 'Projetos reais publicados pela comunidade',
                    ),
                    const SizedBox(height: 14),
                    if (isLoading && creations.isEmpty)
                      const _LoadingState()
                    else if (errorMessage != null && creations.isEmpty)
                      _ErrorState(message: errorMessage!, onRetry: onRetry)
                    else if (creations.isEmpty)
                      const _EmptyState(
                        title: 'Ainda não há descobertas publicadas',
                        message:
                            'Esta categoria está à espera das primeiras criações aprovadas. Volta em breve.',
                      )
                    else ...[
                      if (errorMessage != null)
                        _InlineError(message: errorMessage!, onRetry: onRetry),
                      _CreationGrid(
                        creations: creations,
                        onOpen: onOpenCreation,
                        loadCovers: !dataSaver,
                      ),
                      if (hasMore) ...[
                        const SizedBox(height: 18),
                        Center(
                          child: OutlinedButton.icon(
                            onPressed: isLoadingMore ? null : onLoadMore,
                            icon: isLoadingMore
                                ? const SizedBox(
                                    width: 16,
                                    height: 16,
                                    child: CircularProgressIndicator(strokeWidth: 2),
                                  )
                                : const Icon(Icons.expand_more_rounded),
                            label: Text(
                              isLoadingMore ? 'A carregar...' : 'Carregar mais descobertas',
                            ),
                          ),
                        ),
                      ],
                    ],
                    const SizedBox(height: 28),
                    Center(
                      child: Text(
                        'NEXAUREN DISCOVER  •  DESCOBRE. CRIA. PARTILHA.',
                        textAlign: TextAlign.center,
                        style: theme.textTheme.labelSmall?.copyWith(
                          letterSpacing: 1.3,
                          color: theme.colorScheme.onSurface.withValues(
                            alpha: 0.45,
                          ),
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          );
        },
      ),
    );
  }
}

class _TopBar extends StatelessWidget {
  const _TopBar({
    required this.wide,
    required this.onSearch,
    required this.onToggleTheme,
    required this.isDark,
    required this.dataSaver,
    required this.onToggleDataSaver,
  });

  final bool wide;
  final VoidCallback onSearch;
  final VoidCallback onToggleTheme;
  final bool isDark;
  final bool dataSaver;
  final VoidCallback onToggleDataSaver;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Row(
      children: [
        Container(
          width: 46,
          height: 46,
          alignment: Alignment.center,
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(15),
            gradient: const LinearGradient(
              colors: [Color(0xFF13C8F4), Color(0xFF7445F5), Color(0xFFE342E8)],
              begin: Alignment.topLeft,
              end: Alignment.bottomRight,
            ),
            boxShadow: [
              BoxShadow(
                color: const Color(0xFF7445F5).withValues(alpha: 0.24),
                blurRadius: 18,
                offset: const Offset(0, 7),
              ),
            ],
          ),
          child: const Text(
            'N',
            style: TextStyle(
              color: Colors.white,
              fontSize: 29,
              height: 1,
              fontWeight: FontWeight.w900,
            ),
          ),
        ),
        const SizedBox(width: 11),
        Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              'Nexauren',
              style: theme.textTheme.titleMedium?.copyWith(
                fontWeight: FontWeight.w800,
                height: 1.05,
              ),
            ),
            Text(
              'DISCOVER',
              style: theme.textTheme.labelSmall?.copyWith(
                color: theme.colorScheme.secondary,
                letterSpacing: 2.0,
                fontWeight: FontWeight.w800,
              ),
            ),
          ],
        ),
        const Spacer(),
        if (wide)
          ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 430),
            child: InkWell(
              onTap: onSearch,
              borderRadius: BorderRadius.circular(30),
              child: Container(
                height: 46,
                padding: const EdgeInsets.symmetric(horizontal: 16),
                decoration: BoxDecoration(
                  color: theme.colorScheme.surface.withValues(alpha: 0.8),
                  borderRadius: BorderRadius.circular(30),
                  border: Border.all(
                    color: theme.colorScheme.onSurface.withValues(alpha: 0.09),
                  ),
                ),
                child: Row(
                  children: [
                    Icon(
                      Icons.search_rounded,
                      color: theme.colorScheme.onSurface.withValues(alpha: 0.7),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Text(
                        'Pesquisar criações, autores e categorias',
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: theme.textTheme.bodySmall?.copyWith(
                          color: theme.colorScheme.onSurface.withValues(
                            alpha: 0.62,
                          ),
                        ),
                      ),
                    ),
                    const Icon(
                      Icons.arrow_forward_rounded,
                      size: 16,
                      color: AppPalette.muted,
                    ),
                  ],
                ),
              ),
            ),
          )
        else
          IconButton(
            tooltip: 'Pesquisar',
            onPressed: onSearch,
            icon: const Icon(Icons.search_rounded),
          ),
        const SizedBox(width: 2),
        IconButton(
          tooltip: dataSaver ? 'Ativar capas no feed' : 'Desativar capas e poupar dados',
          onPressed: onToggleDataSaver,
          icon: Icon(
            dataSaver ? Icons.data_saver_on_rounded : Icons.data_saver_off_rounded,
          ),
        ),
        const SizedBox(width: 2),
        IconButton(
          tooltip: isDark ? 'Ativar tema claro' : 'Ativar tema escuro',
          onPressed: onToggleTheme,
          icon: Icon(
            isDark ? Icons.light_mode_rounded : Icons.dark_mode_rounded,
          ),
        ),
      ],
    );
  }
}

class _HeroBanner extends StatelessWidget {
  const _HeroBanner({required this.onExplore});

  final VoidCallback onExplore;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Container(
      width: double.infinity,
      constraints: const BoxConstraints(minHeight: 220),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(28),
        gradient: const LinearGradient(
          colors: [Color(0xFF11164B), Color(0xFF38217D), Color(0xFF761C83)],
          begin: Alignment.centerLeft,
          end: Alignment.bottomRight,
        ),
        border: Border.all(
          color: const Color(0xFF8D76FF).withValues(alpha: 0.32),
        ),
        boxShadow: [
          BoxShadow(
            color: const Color(0xFF602CDA).withValues(alpha: 0.19),
            blurRadius: 30,
            offset: const Offset(0, 12),
          ),
        ],
      ),
      child: Stack(
        children: [
          Positioned(
            right: -24,
            top: -72,
            child: Container(
              width: 250,
              height: 250,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                gradient: RadialGradient(
                  colors: [
                    const Color(0xFF12C8F4).withValues(alpha: 0.3),
                    const Color(0xFF12C8F4).withValues(alpha: 0.0),
                  ],
                ),
              ),
            ),
          ),
          Positioned(
            right: 28,
            bottom: -55,
            child: Transform.rotate(
              angle: -0.18,
              child: Text(
                'N',
                style: TextStyle(
                  fontSize: 260,
                  height: 1,
                  fontWeight: FontWeight.w900,
                  color: Colors.white.withValues(alpha: 0.055),
                ),
              ),
            ),
          ),
          Padding(
            padding: const EdgeInsets.all(26),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 660),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  DecoratedBox(
                    decoration: BoxDecoration(
                      color: Colors.white.withValues(alpha: 0.12),
                      borderRadius: BorderRadius.circular(30),
                      border: Border.all(
                        color: Colors.white.withValues(alpha: 0.18),
                      ),
                    ),
                    child: const Padding(
                      padding: EdgeInsets.symmetric(
                        horizontal: 12,
                        vertical: 7,
                      ),
                      child: Text(
                        'UM UNIVERSO DE CRIATIVIDADE',
                        style: TextStyle(
                          fontSize: 10,
                          letterSpacing: 1.5,
                          color: Colors.white,
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                    ),
                  ),
                  const SizedBox(height: 16),
                  Text.rich(
                    TextSpan(
                      style: theme.textTheme.headlineMedium?.copyWith(
                        color: Colors.white,
                        fontWeight: FontWeight.w900,
                        height: 1.12,
                      ),
                      children: const [
                        TextSpan(text: 'Descobre. '),
                        TextSpan(
                          text: 'Cria. ',
                          style: TextStyle(color: Color(0xFFE45CF0)),
                        ),
                        TextSpan(
                          text: 'Partilha.',
                          style: TextStyle(color: Color(0xFF30D6F8)),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 10),
                  const Text(
                    'Um lugar para encontrar projetos, conhecer criadores e dar visibilidade às tuas ideias.',
                    style: TextStyle(
                      color: Color(0xFFE3E3FF),
                      height: 1.45,
                      fontSize: 14,
                    ),
                  ),
                  const SizedBox(height: 18),
                  FilledButton.icon(
                    onPressed: onExplore,
                    style: FilledButton.styleFrom(
                      backgroundColor: const Color(0xFF15BDEB),
                      foregroundColor: const Color(0xFF07142C),
                      padding: const EdgeInsets.symmetric(
                        horizontal: 18,
                        vertical: 13,
                      ),
                    ),
                    icon: const Icon(Icons.explore_rounded, size: 18),
                    label: const Text('Explorar projetos'),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _CategoryStrip extends StatelessWidget {
  const _CategoryStrip({
    required this.categories,
    required this.selected,
    required this.onSelected,
  });

  final List<String> categories;
  final String selected;
  final ValueChanged<String> onSelected;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return SizedBox(
      height: 44,
      child: ListView.separated(
        scrollDirection: Axis.horizontal,
        itemCount: categories.length,
        separatorBuilder: (_, _) => const SizedBox(width: 8),
        itemBuilder: (context, index) {
          final category = categories[index];
          final isSelected = category == selected;
          return ChoiceChip(
            label: Text(category),
            selected: isSelected,
            onSelected: (_) => onSelected(category),
            showCheckmark: false,
            selectedColor: const Color(0xFF7545EA),
            backgroundColor: theme.colorScheme.surface,
            side: BorderSide(
              color: isSelected
                  ? const Color(0xFF9E80FF)
                  : theme.colorScheme.onSurface.withValues(alpha: 0.08),
            ),
            labelStyle: TextStyle(
              color: isSelected ? Colors.white : theme.colorScheme.onSurface,
              fontWeight: FontWeight.w600,
            ),
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(24),
            ),
          );
        },
      ),
    );
  }
}

class _SectionHeading extends StatelessWidget {
  const _SectionHeading({required this.title, required this.subtitle});

  final String title;
  final String subtitle;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          children: [
            Container(
              width: 4,
              height: 22,
              decoration: BoxDecoration(
                gradient: const LinearGradient(
                  colors: [Color(0xFF16C5F0), Color(0xFF9C50F3)],
                  begin: Alignment.topCenter,
                  end: Alignment.bottomCenter,
                ),
                borderRadius: BorderRadius.circular(5),
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: Text(
                title,
                style: theme.textTheme.titleLarge?.copyWith(
                  fontWeight: FontWeight.w800,
                ),
              ),
            ),
          ],
        ),
        const SizedBox(height: 5),
        Padding(
          padding: const EdgeInsets.only(left: 14),
          child: Text(
            subtitle,
            style: theme.textTheme.bodySmall?.copyWith(
              color: theme.colorScheme.onSurface.withValues(alpha: 0.58),
            ),
          ),
        ),
      ],
    );
  }
}

class _CreationGrid extends StatelessWidget {
  const _CreationGrid({
    required this.creations,
    required this.onOpen,
    required this.loadCovers,
  });

  final List<Creation> creations;
  final ValueChanged<Creation> onOpen;
  final bool loadCovers;

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(
      builder: (context, constraints) {
        return GridView.builder(
          shrinkWrap: true,
          physics: const NeverScrollableScrollPhysics(),
          itemCount: creations.length,
          gridDelegate: SliverGridDelegateWithMaxCrossAxisExtent(
            maxCrossAxisExtent: 310,
            mainAxisExtent: 205,
            crossAxisSpacing: 13,
            mainAxisSpacing: 13,
          ),
          itemBuilder: (context, index) => _CreationCard(
            creation: creations[index],
            onTap: () => onOpen(creations[index]),
            loadCover: loadCovers,
          ),
        );
      },
    );
  }
}

class _CreationCard extends StatelessWidget {
  const _CreationCard({
    required this.creation,
    required this.onTap,
    required this.loadCover,
  });

  final Creation creation;
  final VoidCallback onTap;
  final bool loadCover;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: Colors.transparent,
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(22),
        child: Ink(
          decoration: BoxDecoration(
            gradient: LinearGradient(
              colors: creation.colors,
              begin: Alignment.topLeft,
              end: Alignment.bottomRight,
            ),
            borderRadius: BorderRadius.circular(22),
            border: Border.all(color: Colors.white.withValues(alpha: 0.15)),
            boxShadow: [
              BoxShadow(
                color: creation.colors.first.withValues(alpha: 0.13),
                blurRadius: 18,
                offset: const Offset(0, 8),
              ),
            ],
          ),
          child: Stack(
            children: [
              if (loadCover && creation.coverUrl != null)
                Positioned.fill(
                  child: ClipRRect(
                    borderRadius: BorderRadius.circular(22),
                    child: Image.network(
                      creation.coverUrl!,
                      fit: BoxFit.cover,
                      cacheWidth: 480,
                      filterQuality: FilterQuality.low,
                      errorBuilder: (context, error, stackTrace) =>
                          const SizedBox.expand(),
                    ),
                  ),
                ),
              Positioned.fill(
                child: DecoratedBox(
                  decoration: BoxDecoration(
                    borderRadius: BorderRadius.circular(22),
                    gradient: LinearGradient(
                      colors: [
                        Colors.black.withValues(alpha: 0.12),
                        Colors.black.withValues(alpha: 0.62),
                      ],
                      begin: Alignment.topCenter,
                      end: Alignment.bottomCenter,
                    ),
                  ),
                ),
              ),
              Positioned(
                right: -17,
                top: -28,
                child: Icon(
                  creation.icon,
                  size: 142,
                  color: Colors.white.withValues(alpha: 0.09),
                ),
              ),
              Padding(
                padding: const EdgeInsets.all(17),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Flexible(
                          child: _GlassPill(label: creation.category),
                        ),
                        const SizedBox(width: 8),
                        const Icon(
                          Icons.arrow_outward_rounded,
                          color: Colors.white70,
                          size: 18,
                        ),
                      ],
                    ),
                    const Spacer(),
                    Container(
                      width: 48,
                      height: 48,
                      decoration: BoxDecoration(
                        color: Colors.white.withValues(alpha: 0.16),
                        borderRadius: BorderRadius.circular(15),
                        border: Border.all(
                          color: Colors.white.withValues(alpha: 0.18),
                        ),
                      ),
                      child: Icon(creation.icon, color: Colors.white, size: 27),
                    ),
                    const SizedBox(height: 12),
                    Text(
                      creation.name,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: Theme.of(context).textTheme.titleMedium?.copyWith(
                        color: Colors.white,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                    const SizedBox(height: 3),
                    Text(
                      creation.tagline,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        color: Colors.white70,
                        fontSize: 12,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _GlassPill extends StatelessWidget {
  const _GlassPill({required this.label});

  final String label;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
      decoration: BoxDecoration(
        color: Colors.black.withValues(alpha: 0.18),
        borderRadius: BorderRadius.circular(30),
        border: Border.all(color: Colors.white.withValues(alpha: 0.17)),
      ),
      child: Text(
        label,
        maxLines: 1,
        overflow: TextOverflow.ellipsis,
        style: const TextStyle(
          color: Colors.white,
          fontSize: 10,
          fontWeight: FontWeight.w700,
        ),
      ),
    );
  }
}

class _LoadingState extends StatelessWidget {
  const _LoadingState();

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.symmetric(vertical: 44, horizontal: 20),
      decoration: BoxDecoration(
        color: theme.colorScheme.surface,
        borderRadius: BorderRadius.circular(22),
        border: Border.all(color: theme.dividerColor),
      ),
      child: const Column(
        children: [
          SizedBox(
            width: 34,
            height: 34,
            child: CircularProgressIndicator(strokeWidth: 3),
          ),
          SizedBox(height: 15),
          Text('A descobrir novas criações...', style: TextStyle(fontWeight: FontWeight.w700)),
          SizedBox(height: 5),
          Text('A carregar publicações aprovadas pela comunidade.'),
        ],
      ),
    );
  }
}

class _ErrorState extends StatelessWidget {
  const _ErrorState({required this.message, required this.onRetry});

  final String message;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(22),
      decoration: BoxDecoration(
        color: theme.colorScheme.surface,
        borderRadius: BorderRadius.circular(22),
        border: Border.all(color: theme.colorScheme.error.withValues(alpha: 0.35)),
      ),
      child: Column(
        children: [
          Icon(Icons.cloud_off_rounded, size: 34, color: theme.colorScheme.error),
          const SizedBox(height: 12),
          const Text('Não foi possível carregar o Discover', style: TextStyle(fontWeight: FontWeight.w800)),
          const SizedBox(height: 6),
          Text(message, textAlign: TextAlign.center),
          const SizedBox(height: 14),
          FilledButton.icon(onPressed: onRetry, icon: const Icon(Icons.refresh_rounded), label: const Text('Tentar novamente')),
        ],
      ),
    );
  }
}

class _InlineError extends StatelessWidget {
  const _InlineError({required this.message, required this.onRetry});

  final String message;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: Row(
        children: [
          const Icon(Icons.info_outline_rounded, size: 18),
          const SizedBox(width: 8),
          Expanded(child: Text(message, style: Theme.of(context).textTheme.bodySmall)),
          TextButton(onPressed: onRetry, child: const Text('Repetir')),
        ],
      ),
    );
  }
}

class _EmptyState extends StatelessWidget {
  const _EmptyState({required this.title, required this.message});

  final String title;
  final String message;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(24),
      decoration: BoxDecoration(
        color: Theme.of(context).colorScheme.surface,
        borderRadius: BorderRadius.circular(20),
      ),
      child: Column(
        children: [
          const Icon(Icons.auto_awesome_outlined, size: 32),
          const SizedBox(height: 10),
          Text(title, style: const TextStyle(fontWeight: FontWeight.w700)),
          const SizedBox(height: 4),
          Text(message, textAlign: TextAlign.center),
        ],
      ),
    );
  }
}

abstract final class AppPalette {
  static const muted = Color(0xFFC1C6DE);
}

typedef DiscoverSearch = Future<List<Creation>> Function(String query);

class CreationSearchDelegate extends SearchDelegate<Creation?> {
  CreationSearchDelegate({required this.search});

  final DiscoverSearch search;
  final Map<String, Future<List<Creation>>> _requests = {};

  @override
  String get searchFieldLabel => 'Pesquisar no Discover';

  @override
  List<Widget> buildActions(BuildContext context) => [
    if (query.isNotEmpty)
      IconButton(
        tooltip: 'Limpar pesquisa',
        onPressed: () {
          query = '';
          showSuggestions(context);
        },
        icon: const Icon(Icons.close_rounded),
      ),
  ];

  @override
  Widget buildLeading(BuildContext context) => IconButton(
    tooltip: 'Voltar',
    onPressed: () => close(context, null),
    icon: const Icon(Icons.arrow_back_rounded),
  );

  @override
  Widget buildResults(BuildContext context) => _results(context);

  @override
  Widget buildSuggestions(BuildContext context) => _results(context);

  Widget _results(BuildContext context) {
    final normalizedQuery = query.trim();
    if (normalizedQuery.isEmpty) {
      return const Center(
        child: Text('Pesquisa aplicações, ferramentas, projetos ou criadores.'),
      );
    }

    final future = _requests.putIfAbsent(
      normalizedQuery,
      () => search(normalizedQuery),
    );

    return FutureBuilder<List<Creation>>(
      future: future,
      builder: (context, snapshot) {
        if (snapshot.connectionState != ConnectionState.done) {
          return const Center(child: CircularProgressIndicator());
        }
        if (snapshot.hasError) {
          return const Center(
            child: Padding(
              padding: EdgeInsets.all(24),
              child: Text('Não foi possível concluir a pesquisa. Tenta novamente.'),
            ),
          );
        }
        final results = snapshot.data ?? const <Creation>[];
        if (results.isEmpty) {
          return const Center(child: Text('Não encontrámos resultados.'));
        }
        return ListView.separated(
          padding: const EdgeInsets.all(16),
          itemCount: results.length,
          separatorBuilder: (_, _) => const Divider(height: 1),
          itemBuilder: (context, index) {
            final creation = results[index];
            return ListTile(
              contentPadding: const EdgeInsets.symmetric(
                vertical: 5,
                horizontal: 4,
              ),
              leading: Container(
                width: 48,
                height: 48,
                decoration: BoxDecoration(
                  borderRadius: BorderRadius.circular(14),
                  gradient: LinearGradient(colors: creation.colors),
                ),
                child: Icon(creation.icon, color: Colors.white),
              ),
              title: Text(creation.name),
              subtitle: Text('${creation.category} • ${creation.creator}'),
              trailing: const Icon(Icons.chevron_right_rounded),
              onTap: () => close(context, creation),
            );
          },
        );
      },
    );
  }
}
