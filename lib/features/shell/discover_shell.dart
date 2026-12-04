import 'package:material_ui/material_ui.dart';

import '../../core/models/creation.dart';
import '../../core/models/discover_category.dart';
import '../../core/services/discover_api.dart';
import '../detail/creation_detail_page.dart';
import '../discover/discover_page.dart';
import '../info/discover_info_page.dart';

class DiscoverShell extends StatefulWidget {
  const DiscoverShell({
    super.key,
    this.api,
    required this.isDark,
    required this.onToggleTheme,
  });

  final DiscoverApi? api;
  final bool isDark;
  final VoidCallback onToggleTheme;

  @override
  State<DiscoverShell> createState() => _DiscoverShellState();
}

class _DiscoverShellState extends State<DiscoverShell> {
  int _selectedIndex = 0;
  String _activeCategory = 'Todos';
  final Set<String> _savedIds = <String>{};
  late final DiscoverApi _api = widget.api ?? DiscoverApi();
  List<Creation> _creations = const [];
  List<DiscoverCategory> _categories = const [];
  bool _isLoading = true;
  bool _isLoadingMore = false;
  bool _hasMore = false;
  int _currentPage = 1;
  String? _loadError;

  List<String> get _categoryLabels => [
    'Todos',
    ..._categories.map((category) => category.name),
  ];

  String? get _activeCategorySlug {
    if (_activeCategory == 'Todos') return null;
    for (final category in _categories) {
      if (category.name == _activeCategory) return category.slug;
    }
    return null;
  }

  List<Creation> get _savedCreations => _creations
      .where((creation) => _savedIds.contains(creation.id))
      .toList();

  @override
  void initState() {
    super.initState();
    _initializeDiscover();
  }

  Future<void> _initializeDiscover() async {
    try {
      final categories = await _api.getCategories();
      if (mounted) setState(() => _categories = categories);
    } catch (_) {
      // Categories are optional for the first load; the API error is shown
      // if the discovery feed itself cannot be loaded.
    }
    await _loadDiscoveries(reset: true);
  }

  Future<void> _loadDiscoveries({bool reset = true}) async {
    final nextPage = reset ? 1 : _currentPage + 1;
    if (reset) {
      setState(() {
        _isLoading = true;
        _loadError = null;
        _creations = const [];
      });
    } else {
      setState(() => _isLoadingMore = true);
    }

    try {
      final result = await _api.getDiscoveries(
        category: _activeCategorySlug,
        page: nextPage,
      );
      if (!mounted) return;
      setState(() {
        _creations = reset ? result.items : [..._creations, ...result.items];
        _currentPage = result.page;
        _hasMore = result.hasMore;
        _loadError = null;
      });
    } on DiscoverApiException catch (error) {
      if (!mounted) return;
      setState(() => _loadError = error.message);
    } catch (_) {
      if (!mounted) return;
      setState(() => _loadError =
          'Ocorreu um erro inesperado ao carregar as descobertas.');
    } finally {
      if (mounted) {
        setState(() {
          _isLoading = false;
          _isLoadingMore = false;
        });
      }
    }
  }

  @override
  void dispose() {
    _api.close();
    super.dispose();
  }

  void _selectCategory(String category) {
    setState(() {
      _activeCategory = category;
      _selectedIndex = 0;
    });
    _loadDiscoveries(reset: true);
  }

  void _loadMore() {
    if (!_isLoadingMore && _hasMore) {
      _loadDiscoveries(reset: false);
    }
  }

  void _toggleSaved(Creation creation) {
    setState(() {
      if (!_savedIds.add(creation.id)) {
        _savedIds.remove(creation.id);
      }
    });
  }

  Future<List<Creation>> _searchDiscoveries(String query) async {
    final result = await _api.getDiscoveries(
      query: query,
      limit: 40,
    );
    return result.items;
  }

  Future<void> _openSearch() async {
    final result = await showSearch<Creation?>(
      context: context,
      delegate: CreationSearchDelegate(search: _searchDiscoveries),
    );
    if (!mounted || result == null) return;
    _openCreation(result);
  }

  void _openInfo() {
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => const DiscoverInfoPage(),
      ),
    );
  }

  void _openCreation(Creation creation) {
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => CreationDetailPage(
          creation: creation,
          api: _api,
          isSaved: _savedIds.contains(creation.id),
          onToggleSaved: () => _toggleSaved(creation),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final wide = MediaQuery.sizeOf(context).width >= 860;

    final pages = <Widget>[
      DiscoverPage(
        activeCategory: _activeCategory,
        categories: _categoryLabels,
        creations: _creations,
        isLoading: _isLoading,
        isLoadingMore: _isLoadingMore,
        hasMore: _hasMore,
        errorMessage: _loadError,
        onRetry: () => _loadDiscoveries(reset: true),
        onLoadMore: _loadMore,
        onSelectCategory: _selectCategory,
        onOpenCreation: _openCreation,
        onSearch: _openSearch,
        onToggleTheme: widget.onToggleTheme,
        isDark: widget.isDark,
      ),
      _CategoriesPage(
        categories: _categoryLabels,
        onSelectCategory: _selectCategory,
      ),
      const _CreatePage(),
      _SavedPage(creations: _savedCreations, onOpenCreation: _openCreation),
      _ProfilePage(onOpenInfo: _openInfo),
    ];

    return Scaffold(
      body: SafeArea(
        child: Row(
          children: [
            if (wide) ...[
              _SideNavigation(
                selectedIndex: _selectedIndex,
                onDestinationSelected: (index) =>
                    setState(() => _selectedIndex = index),
              ),
              VerticalDivider(
                width: 1,
                thickness: 1,
                color: Theme.of(context).dividerColor,
              ),
            ],
            Expanded(
              child: IndexedStack(index: _selectedIndex, children: pages),
            ),
          ],
        ),
      ),
      bottomNavigationBar: wide
          ? null
          : NavigationBar(
              selectedIndex: _selectedIndex,
              onDestinationSelected: (index) =>
                  setState(() => _selectedIndex = index),
              destinations: const [
                NavigationDestination(
                  icon: Icon(Icons.explore_outlined),
                  selectedIcon: Icon(Icons.explore_rounded),
                  label: 'Descobrir',
                ),
                NavigationDestination(
                  icon: Icon(Icons.grid_view_outlined),
                  selectedIcon: Icon(Icons.grid_view_rounded),
                  label: 'Categorias',
                ),
                NavigationDestination(
                  icon: Icon(Icons.add_box_outlined),
                  selectedIcon: Icon(Icons.add_box_rounded),
                  label: 'Criar',
                ),
                NavigationDestination(
                  icon: Icon(Icons.bookmark_border_rounded),
                  selectedIcon: Icon(Icons.bookmark_rounded),
                  label: 'Guardados',
                ),
                NavigationDestination(
                  icon: Icon(Icons.person_outline_rounded),
                  selectedIcon: Icon(Icons.person_rounded),
                  label: 'Perfil',
                ),
              ],
            ),
    );
  }
}

class _SideNavigation extends StatelessWidget {
  const _SideNavigation({
    required this.selectedIndex,
    required this.onDestinationSelected,
  });

  final int selectedIndex;
  final ValueChanged<int> onDestinationSelected;

  @override
  Widget build(BuildContext context) {
    final extended = MediaQuery.sizeOf(context).width >= 1120;
    final theme = Theme.of(context);

    return NavigationRail(
      selectedIndex: selectedIndex,
      onDestinationSelected: onDestinationSelected,
      extended: extended,
      labelType: extended ? null : NavigationRailLabelType.all,
      minWidth: 76,
      minExtendedWidth: 218,
      backgroundColor: theme.scaffoldBackgroundColor,
      leading: Padding(
        padding: const EdgeInsets.fromLTRB(8, 14, 8, 28),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Container(
              width: 39,
              height: 39,
              alignment: Alignment.center,
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(13),
                gradient: const LinearGradient(
                  colors: [
                    Color(0xFF13C8F4),
                    Color(0xFF7445F5),
                    Color(0xFFE342E8),
                  ],
                ),
              ),
              child: const Text(
                'N',
                style: TextStyle(
                  color: Colors.white,
                  fontSize: 25,
                  fontWeight: FontWeight.w900,
                ),
              ),
            ),
            if (extended) ...[
              const SizedBox(width: 10),
              const Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'Nexauren',
                    style: TextStyle(fontWeight: FontWeight.w800),
                  ),
                  Text(
                    'DISCOVER',
                    style: TextStyle(
                      color: Color(0xFF20C7EE),
                      fontSize: 9,
                      letterSpacing: 1.7,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                ],
              ),
            ],
          ],
        ),
      ),
      destinations: const [
        NavigationRailDestination(
          icon: Icon(Icons.explore_outlined),
          selectedIcon: Icon(Icons.explore_rounded),
          label: Text('Descobrir'),
        ),
        NavigationRailDestination(
          icon: Icon(Icons.grid_view_outlined),
          selectedIcon: Icon(Icons.grid_view_rounded),
          label: Text('Categorias'),
        ),
        NavigationRailDestination(
          icon: Icon(Icons.add_box_outlined),
          selectedIcon: Icon(Icons.add_box_rounded),
          label: Text('Criar'),
        ),
        NavigationRailDestination(
          icon: Icon(Icons.bookmark_border_rounded),
          selectedIcon: Icon(Icons.bookmark_rounded),
          label: Text('Guardados'),
        ),
        NavigationRailDestination(
          icon: Icon(Icons.person_outline_rounded),
          selectedIcon: Icon(Icons.person_rounded),
          label: Text('Perfil'),
        ),
      ],
    );
  }
}

class _CreatePage extends StatelessWidget {
  const _CreatePage();

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final features = [
      (
        Icons.photo_library_outlined,
        'Capa e galeria',
        'Apresenta a tua criação com imagens e pré-visualizações.',
      ),
      (
        Icons.description_outlined,
        'Descrição e detalhes',
        'Explica o que criaste, para quem serve e como funciona.',
      ),
      (
        Icons.link_rounded,
        'Ligações e ficheiros',
        'Adiciona websites, downloads e documentação.',
      ),
      (
        Icons.sell_outlined,
        'Categorias e etiquetas',
        'Ajuda as pessoas a encontrar o teu trabalho.',
      ),
    ];

    return SafeArea(
      child: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 760),
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(24),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Container(
                  width: 62,
                  height: 62,
                  decoration: BoxDecoration(
                    borderRadius: BorderRadius.circular(19),
                    gradient: const LinearGradient(
                      colors: [
                        Color(0xFF13C8F4),
                        Color(0xFF7445F5),
                        Color(0xFFE342E8),
                      ],
                    ),
                    boxShadow: [
                      BoxShadow(
                        color: const Color(0xFF7445F5).withValues(alpha: 0.2),
                        blurRadius: 22,
                        offset: const Offset(0, 8),
                      ),
                    ],
                  ),
                  child: const Icon(
                    Icons.add_rounded,
                    color: Colors.white,
                    size: 36,
                  ),
                ),
                const SizedBox(height: 22),
                Text(
                  'Dá forma à tua próxima criação',
                  style: theme.textTheme.headlineSmall?.copyWith(
                    fontWeight: FontWeight.w900,
                  ),
                ),
                const SizedBox(height: 8),
                Text(
                  'O Discover foi pensado para receber muito mais do que aplicações. '
                  'Podes apresentar ferramentas, jogos, websites, arte, música, '
                  'conteúdos educativos e outras ideias.',
                  style: theme.textTheme.bodyLarge?.copyWith(
                    color: theme.colorScheme.onSurface.withValues(alpha: 0.65),
                    height: 1.55,
                  ),
                ),
                const SizedBox(height: 26),
                Text(
                  'A tua publicação poderá incluir',
                  style: theme.textTheme.titleLarge?.copyWith(
                    fontWeight: FontWeight.w800,
                  ),
                ),
                const SizedBox(height: 12),
                ...features.map(
                  (feature) => Padding(
                    padding: const EdgeInsets.only(bottom: 10),
                    child: Container(
                      padding: const EdgeInsets.all(15),
                      decoration: BoxDecoration(
                        color: theme.colorScheme.surface,
                        borderRadius: BorderRadius.circular(17),
                        border: Border.all(color: theme.dividerColor),
                      ),
                      child: Row(
                        children: [
                          Container(
                            width: 42,
                            height: 42,
                            decoration: BoxDecoration(
                              color: theme.colorScheme.primary.withValues(alpha: 0.13),
                              borderRadius: BorderRadius.circular(13),
                            ),
                            child: Icon(
                              feature.$1,
                              color: theme.colorScheme.primary,
                            ),
                          ),
                          const SizedBox(width: 13),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  feature.$2,
                                  style: const TextStyle(fontWeight: FontWeight.w800),
                                ),
                                const SizedBox(height: 3),
                                Text(
                                  feature.$3,
                                  style: theme.textTheme.bodySmall?.copyWith(
                                    color: theme.colorScheme.onSurface
                                        .withValues(alpha: 0.62),
                                    height: 1.4,
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
                const SizedBox(height: 16),
                SizedBox(
                  width: double.infinity,
                  child: FilledButton.icon(
                    onPressed: () {
                      ScaffoldMessenger.of(context).showSnackBar(
                        const SnackBar(
                          content: Text(
                            'O Creator Studio e a publicação serão ligados na próxima fase.',
                          ),
                        ),
                      );
                    },
                    icon: const Icon(Icons.rocket_launch_rounded),
                    label: const Text('Preparar uma publicação'),
                    style: FilledButton.styleFrom(
                      padding: const EdgeInsets.symmetric(vertical: 16),
                    ),
                  ),
                ),
                const SizedBox(height: 10),
                Center(
                  child: Text(
                    'Prévia do espaço de criação — ainda não envia publicações.',
                    textAlign: TextAlign.center,
                    style: theme.textTheme.bodySmall?.copyWith(
                      color: theme.colorScheme.onSurface.withValues(alpha: 0.48),
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _CategoriesPage extends StatelessWidget {
  const _CategoriesPage({
    required this.categories,
    required this.onSelectCategory,
  });

  final List<String> categories;
  final ValueChanged<String> onSelectCategory;

  IconData _iconFor(String category) {
    switch (category) {
      case 'Aplicações':
        return Icons.apps_rounded;
      case 'Ferramentas':
        return Icons.handyman_outlined;
      case 'Websites':
        return Icons.language_rounded;
      case 'Educação':
        return Icons.school_outlined;
      case 'Design':
      case 'Arte':
        return Icons.palette_outlined;
      case 'Música':
        return Icons.music_note_rounded;
      case 'Vídeos':
        return Icons.play_circle_outline_rounded;
      case 'Livros':
        return Icons.menu_book_rounded;
      case 'Produtos':
        return Icons.shopping_bag_outlined;
      case 'Serviços':
        return Icons.work_outline_rounded;
      case 'Jogos':
        return Icons.sports_esports_rounded;
      default:
        return Icons.auto_awesome_rounded;
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final visibleCategories = categories
        .where((item) => item != 'Todos')
        .toList();

    return SafeArea(
      child: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 1100),
          child: CustomScrollView(
            slivers: [
              SliverPadding(
                padding: const EdgeInsets.fromLTRB(22, 28, 22, 14),
                sliver: SliverToBoxAdapter(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'Explorar categorias',
                        style: theme.textTheme.headlineSmall?.copyWith(
                          fontWeight: FontWeight.w900,
                        ),
                      ),
                      const SizedBox(height: 7),
                      Text(
                        'Encontra criações por área de interesse.',
                        style: theme.textTheme.bodyMedium?.copyWith(
                          color: theme.colorScheme.onSurface.withValues(
                            alpha: 0.62,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
              SliverPadding(
                padding: const EdgeInsets.fromLTRB(22, 4, 22, 32),
                sliver: SliverGrid(
                  delegate: SliverChildBuilderDelegate((context, index) {
                    final category = visibleCategories[index];
                    final color = [
                      const Color(0xFF7545EA),
                      const Color(0xFF0B9EC9),
                      const Color(0xFF0D9188),
                      const Color(0xFFDB4DAD),
                      const Color(0xFF466DD4),
                      const Color(0xFFB56B2A),
                    ][index % 6];

                    return Material(
                      color: theme.colorScheme.surface,
                      borderRadius: BorderRadius.circular(22),
                      child: InkWell(
                        borderRadius: BorderRadius.circular(22),
                        onTap: () => onSelectCategory(category),
                        child: Container(
                          padding: const EdgeInsets.all(19),
                          decoration: BoxDecoration(
                            borderRadius: BorderRadius.circular(22),
                            border: Border.all(color: theme.dividerColor),
                          ),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Container(
                                width: 48,
                                height: 48,
                                decoration: BoxDecoration(
                                  color: color.withValues(alpha: 0.17),
                                  borderRadius: BorderRadius.circular(15),
                                ),
                                child: Icon(
                                  _iconFor(category),
                                  color: color,
                                  size: 26,
                                ),
                              ),
                              const Spacer(),
                              Text(
                                category,
                                style: theme.textTheme.titleMedium?.copyWith(
                                  fontWeight: FontWeight.w800,
                                ),
                              ),
                              const SizedBox(height: 4),
                              Text(
                                'Explorar criações',
                                style: theme.textTheme.bodySmall?.copyWith(
                                  color: theme.colorScheme.onSurface.withValues(
                                    alpha: 0.58,
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                    );
                  }, childCount: visibleCategories.length),
                  gridDelegate: const SliverGridDelegateWithMaxCrossAxisExtent(
                    maxCrossAxisExtent: 270,
                    mainAxisExtent: 166,
                    crossAxisSpacing: 13,
                    mainAxisSpacing: 13,
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _SavedPage extends StatelessWidget {
  const _SavedPage({required this.creations, required this.onOpenCreation});

  final List<Creation> creations;
  final ValueChanged<Creation> onOpenCreation;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return SafeArea(
      child: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 980),
          child: CustomScrollView(
            slivers: [
              SliverPadding(
                padding: const EdgeInsets.fromLTRB(22, 28, 22, 12),
                sliver: SliverToBoxAdapter(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'Guardados',
                        style: theme.textTheme.headlineSmall?.copyWith(
                          fontWeight: FontWeight.w900,
                        ),
                      ),
                      const SizedBox(height: 6),
                      const Text('As criações que queres voltar a visitar.'),
                    ],
                  ),
                ),
              ),
              if (creations.isEmpty)
                const SliverFillRemaining(
                  hasScrollBody: false,
                  child: Center(
                    child: Padding(
                      padding: EdgeInsets.all(30),
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Icon(Icons.bookmark_border_rounded, size: 44),
                          SizedBox(height: 12),
                          Text(
                            'Ainda não guardaste nenhuma criação.',
                            style: TextStyle(fontWeight: FontWeight.w700),
                          ),
                          SizedBox(height: 5),
                          Text('Abre uma publicação e toca em Guardar.'),
                        ],
                      ),
                    ),
                  ),
                )
              else
                SliverPadding(
                  padding: const EdgeInsets.fromLTRB(22, 8, 22, 30),
                  sliver: SliverList.separated(
                    itemCount: creations.length,
                    separatorBuilder: (_, _) => const SizedBox(height: 10),
                    itemBuilder: (context, index) {
                      final creation = creations[index];
                      return ListTile(
                        onTap: () => onOpenCreation(creation),
                        contentPadding: const EdgeInsets.all(12),
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(18),
                          side: BorderSide(color: theme.dividerColor),
                        ),
                        leading: Container(
                          width: 52,
                          height: 52,
                          decoration: BoxDecoration(
                            borderRadius: BorderRadius.circular(15),
                            gradient: LinearGradient(colors: creation.colors),
                          ),
                          child: Icon(creation.icon, color: Colors.white),
                        ),
                        title: Text(
                          creation.name,
                          style: const TextStyle(fontWeight: FontWeight.w800),
                        ),
                        subtitle: Text(
                          '${creation.category} • ${creation.creator}',
                        ),
                        trailing: const Icon(Icons.chevron_right_rounded),
                      );
                    },
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }
}

class _ProfilePage extends StatelessWidget {
  const _ProfilePage({required this.onOpenInfo});

  final VoidCallback onOpenInfo;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return SafeArea(
      child: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 700),
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                Container(
                  width: 88,
                  height: 88,
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    gradient: const LinearGradient(
                      colors: [
                        Color(0xFF13C8F4),
                        Color(0xFF7445F5),
                        Color(0xFFE342E8),
                      ],
                    ),
                    boxShadow: [
                      BoxShadow(
                        color: const Color(0xFF7445F5).withValues(alpha: 0.22),
                        blurRadius: 24,
                      ),
                    ],
                  ),
                  child: const Icon(
                    Icons.person_rounded,
                    color: Colors.white,
                    size: 44,
                  ),
                ),
                const SizedBox(height: 20),
                Text(
                  'O teu espaço começa aqui',
                  textAlign: TextAlign.center,
                  style: theme.textTheme.headlineSmall?.copyWith(
                    fontWeight: FontWeight.w900,
                  ),
                ),
                const SizedBox(height: 9),
                Text(
                  'Cria um perfil, apresenta os teus projetos e acompanha os criadores que te inspiram.',
                  textAlign: TextAlign.center,
                  style: theme.textTheme.bodyLarge?.copyWith(
                    color: theme.colorScheme.onSurface.withValues(alpha: 0.64),
                    height: 1.5,
                  ),
                ),
                const SizedBox(height: 22),
                FilledButton.icon(
                  onPressed: () {
                    ScaffoldMessenger.of(context).showSnackBar(
                      const SnackBar(
                        content: Text(
                          'A criação de contas será ligada ao Firebase na próxima fase.',
                        ),
                      ),
                    );
                  },
                  icon: const Icon(Icons.person_add_alt_1_rounded),
                  label: const Text('Criar perfil'),
                ),
                const SizedBox(height: 10),
                Text(
                  'Autenticação ainda não está ligada nesta pré-versão.',
                  textAlign: TextAlign.center,
                  style: theme.textTheme.bodySmall?.copyWith(
                    color: theme.colorScheme.onSurface.withValues(alpha: 0.48),
                  ),
                ),
                const SizedBox(height: 28),
                SizedBox(
                  width: double.infinity,
                  child: OutlinedButton.icon(
                    onPressed: onOpenInfo,
                    icon: const Icon(Icons.info_outline_rounded),
                    label: const Text('Sobre, ajuda e perguntas frequentes'),
                    style: OutlinedButton.styleFrom(
                      padding: const EdgeInsets.symmetric(vertical: 14),
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
