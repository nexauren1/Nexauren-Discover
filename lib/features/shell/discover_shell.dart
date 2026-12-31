import 'package:material_ui/material_ui.dart';
import 'package:firebase_auth/firebase_auth.dart';

import '../../core/models/creation.dart';
import '../../core/models/discover_category.dart';
import '../../core/services/discover_api.dart';
import '../../core/services/firebase_auth_service.dart';
import '../auth/auth_page.dart';
import '../creator/creator_onboarding_page.dart';
import '../creator/creator_studio_page.dart';
import '../admin/discover_admin_page.dart';
import '../detail/creation_detail_page.dart';
import '../discover/discover_page.dart';
import '../info/discover_info_page.dart';

class DiscoverShell extends StatefulWidget {
  const DiscoverShell({
    super.key,
    this.api,
    required this.isDark,
    required this.onToggleTheme,
    this.firebaseReady = false,
  });

  final DiscoverApi? api;
  final bool isDark;
  final VoidCallback onToggleTheme;
  final bool firebaseReady;

  @override
  State<DiscoverShell> createState() => _DiscoverShellState();
}

class _DiscoverShellState extends State<DiscoverShell> {
  int _selectedIndex = 0;
  String _activeCategory = 'Todos';
  bool _dataSaver = true;
  final Set<String> _savedIds = <String>{};
  List<Creation> _savedItems = const [];
  String? _savedItemsUid;
  late final DiscoverApi _api = widget.api ?? DiscoverApi();
  List<Creation> _creations = const [];
  List<DiscoverCategory> _categories = const [];
  bool _isLoading = true;
  bool _isLoadingMore = false;
  bool _hasMore = false;
  int _currentPage = 1;
  int _searchGeneration = 0;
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

  List<Creation> get _savedCreations => _savedItems;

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

  void _toggleDataSaver() {
    setState(() => _dataSaver = !_dataSaver);
  }

  void _selectTab(int index) {
    setState(() => _selectedIndex = index);
    if (index == 3) _loadSavedItems();
  }

  Future<void> _loadSavedItems() async {
    final user = FirebaseAuth.instance.currentUser;
    if (user == null || !user.emailVerified) {
      if (mounted) {
        setState(() {
          _savedItems = const [];
          _savedIds.clear();
          _savedItemsUid = null;
        });
      }
      return;
    }
    if (_savedItemsUid == user.uid) return;

    try {
      final token = await user.getIdToken();
      if (token == null || token.isEmpty) {
        throw const DiscoverApiException('A sessão expirou. Inicia sessão novamente.');
      }
      final saved = await _api.getMySavedDiscoveries(token);
      if (!mounted) return;
      setState(() {
        _savedItems = saved;
        _savedIds
          ..clear()
          ..addAll(saved.map((item) => item.id));
        _savedItemsUid = user.uid;
      });
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Não foi possível carregar os guardados: $error')),
        );
      }
    }
  }

  Future<void> _toggleSaved(Creation creation) async {
    final user = FirebaseAuth.instance.currentUser;
    if (user == null || !user.emailVerified) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Inicia sessão e confirma o email para guardar descobertas.')),
        );
      }
      await _openAuth();
      return;
    }

    try {
      final token = await user.getIdToken();
      if (token == null || token.isEmpty) {
        throw const DiscoverApiException('A sessão expirou. Inicia sessão novamente.');
      }
      await _api.toggleSavedDiscovery(token, creation);
      if (!mounted) return;
      setState(() {
        if (_savedIds.remove(creation.id)) {
          _savedItems = _savedItems.where((item) => item.id != creation.id).toList();
        } else {
          _savedIds.add(creation.id);
          _savedItems = [creation, ..._savedItems.where((item) => item.id != creation.id)];
        }
        _savedItemsUid = user.uid;
      });
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Não foi possível atualizar os guardados: $error')),
        );
      }
    }
  }

  Future<List<Creation>> _searchDiscoveries(String query) async {
    final generation = ++_searchGeneration;
    final normalized = query.trim();
    if (normalized.length < 2) return const [];

    // Debounce typing so only the latest query reaches Firestore.
    await Future<void>.delayed(const Duration(milliseconds: 350));
    if (!mounted || generation != _searchGeneration) return const [];

    final result = await _api.getDiscoveries(
      query: normalized,
      limit: 20,
    );
    if (!mounted || generation != _searchGeneration) return const [];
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

  Future<void> _openAuth() async {
    if (!widget.firebaseReady) return;
    await Navigator.of(context).push<bool>(
      MaterialPageRoute<bool>(
        builder: (_) => AuthPage(
          api: _api,
          authService: DiscoverAuthService(),
        ),
      ),
    );
  }

  void _openProfileTab() {
    setState(() => _selectedIndex = 4);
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
        dataSaver: _dataSaver,
        onToggleDataSaver: _toggleDataSaver,
      ),
      _CategoriesPage(
        categories: _categoryLabels,
        onSelectCategory: _selectCategory,
      ),
      _CreatePage(onOpenProfile: _openProfileTab),
      _SavedPage(creations: _savedCreations, onOpenCreation: _openCreation),
      _ProfilePage(
        api: _api,
        authAvailable: widget.firebaseReady,
        onOpenAuth: _openAuth,
        onOpenInfo: _openInfo,
      ),
    ];

    return Scaffold(
      body: SafeArea(
        child: Row(
          children: [
            if (wide) ...[
              _SideNavigation(
                selectedIndex: _selectedIndex,
                onDestinationSelected: _selectTab,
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
              onDestinationSelected: _selectTab,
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
  const _CreatePage({required this.onOpenProfile});

  final VoidCallback onOpenProfile;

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
                    onPressed: onOpenProfile,
                    icon: const Icon(Icons.rocket_launch_rounded),
                    label: const Text('Entrar ou criar perfil de criador'),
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

class _ProfilePage extends StatefulWidget {
  const _ProfilePage({
    required this.api,
    required this.authAvailable,
    required this.onOpenAuth,
    required this.onOpenInfo,
  });

  final DiscoverApi api;
  final bool authAvailable;
  final VoidCallback onOpenAuth;
  final VoidCallback onOpenInfo;

  @override
  State<_ProfilePage> createState() => _ProfilePageState();
}

class _ProfilePageState extends State<_ProfilePage> {
  late final DiscoverAuthService? _auth =
      widget.authAvailable ? DiscoverAuthService() : null;
  String? _accountUid;
  Future<Map<String, dynamic>>? _accountFuture;
  bool _verificationBusy = false;
  Future<bool>? _adminClaimFuture;

  Future<Map<String, dynamic>> _loadAccount(User user) async {
    final token = await user.getIdToken();
    if (token == null || token.isEmpty) {
      throw const DiscoverApiException('A sessão Firebase expirou. Inicia sessão novamente.');
    }
    return widget.api.getCurrentAccount(token);
  }

  Future<void> _resendVerification(User user) async {
    setState(() => _verificationBusy = true);
    try {
      await _auth!.resendVerification(user);
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Email de confirmação enviado.')),
        );
      }
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(error.toString())),
        );
      }
    } finally {
      if (mounted) setState(() => _verificationBusy = false);
    }
  }

  Future<void> _checkVerification(User user) async {
    setState(() => _verificationBusy = true);
    try {
      final refreshed = await _auth!.reloadCurrentUser();
      if (refreshed.emailVerified) {
        setState(() {
          _accountUid = null;
          _accountFuture = null;
        });
      } else if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('O email ainda não aparece como confirmado.')),
        );
      }
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(error.toString())),
        );
      }
    } finally {
      if (mounted) setState(() => _verificationBusy = false);
    }
  }

  Future<void> _openCreatorSetup(User user) async {
    final created = await Navigator.of(context).push<bool>(
      MaterialPageRoute<bool>(
        builder: (_) => CreatorOnboardingPage(api: widget.api, user: user),
      ),
    );
    if (created == true && mounted) {
      setState(() {
        _accountUid = user.uid;
        _accountFuture = _loadAccount(user);
      });
    }
  }

  Future<bool> _loadAdminClaim(User user) async {
    try {
      final tokenResult = await user.getIdTokenResult();
      return tokenResult.claims?['admin'] == true;
    } catch (_) {
      return false;
    }
  }

  Future<void> _openAdminReview(User user) async {
    await Navigator.of(context).push<void>(
      MaterialPageRoute<void>(
        builder: (_) => DiscoverAdminPage(api: widget.api, user: user),
      ),
    );
    if (mounted) {
      setState(() => _accountFuture = _loadAccount(user));
    }
  }

  Future<void> _openCreatorStudio(User user) async {
    await Navigator.of(context).push<void>(
      MaterialPageRoute<void>(
        builder: (_) => CreatorStudioPage(api: widget.api, user: user),
      ),
    );
  }

  Future<void> _signOut() async {
    try {
      await _auth!.signOut();
      if (mounted) {
        setState(() {
          _accountUid = null;
          _accountFuture = null;
          _adminClaimFuture = null;
        });
      }
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Não foi possível terminar a sessão: $error')),
        );
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    if (!widget.authAvailable || _auth == null) {
      return _AccountScaffold(
        onOpenInfo: widget.onOpenInfo,
        child: _AccountWelcome(
          configured: false,
          onOpenAuth: widget.onOpenAuth,
        ),
      );
    }

    return StreamBuilder<User?>(
      stream: _auth.authStateChanges,
      builder: (context, snapshot) {
        final user = snapshot.data;
        if (snapshot.connectionState == ConnectionState.waiting && user == null) {
          return const Center(child: CircularProgressIndicator());
        }
        if (user == null) {
          _accountUid = null;
          _accountFuture = null;
          return _AccountScaffold(
            onOpenInfo: widget.onOpenInfo,
            child: _AccountWelcome(
              configured: true,
              onOpenAuth: widget.onOpenAuth,
            ),
          );
        }

        if (!user.emailVerified) {
          return _AccountScaffold(
            onOpenInfo: widget.onOpenInfo,
            child: _EmailVerificationPanel(
              email: user.email ?? '',
              busy: _verificationBusy,
              onResend: () => _resendVerification(user),
              onCheck: () => _checkVerification(user),
              onSignOut: _signOut,
            ),
          );
        }

        if (_accountUid != user.uid) {
          _accountUid = user.uid;
          _accountFuture = _loadAccount(user);
          _adminClaimFuture = _loadAdminClaim(user);
        }

        return _AccountScaffold(
          onOpenInfo: widget.onOpenInfo,
          child: FutureBuilder<Map<String, dynamic>>(
            future: _accountFuture,
            builder: (context, accountSnapshot) {
              if (accountSnapshot.connectionState == ConnectionState.waiting) {
                return const Center(child: CircularProgressIndicator());
              }
              if (accountSnapshot.hasError) {
                return _AccountErrorPanel(
                  message: accountSnapshot.error.toString(),
                  onRetry: () => setState(() => _accountFuture = _loadAccount(user)),
                  onSignOut: _signOut,
                );
              }

              final data = accountSnapshot.data ?? const <String, dynamic>{};
              final account = data['account'] is Map
                  ? Map<String, dynamic>.from(data['account'] as Map)
                  : const <String, dynamic>{};
              final creator = data['creator_profile'] is Map
                  ? Map<String, dynamic>.from(data['creator_profile'] as Map)
                  : null;
              final displayName = (account['display_name'] as String?)?.trim();
              final name = displayName != null && displayName.isNotEmpty
                  ? displayName
                  : (user.email ?? 'Utilizador');

              return Center(
                child: ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: 760),
                  child: SingleChildScrollView(
                    padding: const EdgeInsets.all(22),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        Container(
                          padding: const EdgeInsets.all(24),
                          decoration: BoxDecoration(
                            borderRadius: BorderRadius.circular(25),
                            gradient: const LinearGradient(
                              colors: [
                                Color(0xFF16BDEB),
                                Color(0xFF7445F5),
                                Color(0xFF9B4BE8),
                              ],
                            ),
                            boxShadow: [
                              BoxShadow(
                                color: const Color(0xFF7445F5).withValues(alpha: 0.18),
                                blurRadius: 26,
                                offset: const Offset(0, 10),
                              ),
                            ],
                          ),
                          child: Row(
                            children: [
                              CircleAvatar(
                                radius: 30,
                                backgroundColor: Colors.white.withValues(alpha: 0.2),
                                child: const Icon(Icons.person_rounded, color: Colors.white, size: 34),
                              ),
                              const SizedBox(width: 15),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(
                                      'Olá, $name',
                                      style: const TextStyle(
                                        color: Colors.white,
                                        fontSize: 21,
                                        fontWeight: FontWeight.w900,
                                      ),
                                    ),
                                    const SizedBox(height: 4),
                                    Text(
                                      user.email ?? '',
                                      style: const TextStyle(color: Colors.white70),
                                    ),
                                  ],
                                ),
                              ),
                              const Icon(Icons.verified_rounded, color: Colors.white, size: 25),
                            ],
                          ),
                        ),
                        const SizedBox(height: 22),
                        Text(
                          'A tua conta',
                          style: theme.textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w900),
                        ),
                        const SizedBox(height: 10),
                        _AccountInfoTile(
                          icon: Icons.person_outline_rounded,
                          title: 'Conta pessoal',
                          subtitle: 'Ativa para explorar, guardar e acompanhar criadores.',
                        ),
                        const SizedBox(height: 12),
                        if (creator == null)
                          _AccountInfoTile(
                            icon: Icons.palette_outlined,
                            title: 'Perfil de criador ainda não criado',
                            subtitle: 'Podes ativar um perfil público sem criar outra conta ou outro login.',
                            action: FilledButton.icon(
                              onPressed: () => _openCreatorSetup(user),
                              icon: const Icon(Icons.add_rounded),
                              label: const Text('Ativar perfil de criador'),
                            ),
                          )
                        else
                          _AccountInfoTile(
                            icon: Icons.auto_awesome_rounded,
                            title: 'Perfil de criador ativo',
                            subtitle: '@${creator['handle'] ?? ''} · ${creator['public_name'] ?? name}',
                            action: FilledButton.icon(
                              onPressed: () => _openCreatorStudio(user),
                              icon: const Icon(Icons.dashboard_customize_rounded),
                              label: const Text('Abrir Creator Studio'),
                            ),
                          ),
                        const SizedBox(height: 16),
                        FutureBuilder<bool>(
                          future: _adminClaimFuture,
                          builder: (context, adminSnapshot) {
                            if (adminSnapshot.data != true) {
                              return const SizedBox.shrink();
                            }
                            return Padding(
                              padding: const EdgeInsets.only(bottom: 10),
                              child: FilledButton.icon(
                                onPressed: () => _openAdminReview(user),
                                icon: const Icon(Icons.admin_panel_settings_rounded),
                                label: const Text('Abrir Discover Admin'),
                              ),
                            );
                          },
                        ),
                        OutlinedButton.icon(
                          onPressed: _signOut,
                          icon: const Icon(Icons.logout_rounded),
                          label: const Text('Terminar sessão'),
                        ),
                      ],
                    ),
                  ),
                ),
              );
            },
          ),
        );
      },
    );
  }
}

class _AccountScaffold extends StatelessWidget {
  const _AccountScaffold({required this.child, required this.onOpenInfo});

  final Widget child;
  final VoidCallback onOpenInfo;

  @override
  Widget build(BuildContext context) {
    return SafeArea(
      child: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(22, 18, 22, 8),
            child: Row(
              children: [
                const Expanded(
                  child: Text(
                    'O teu espaço',
                    style: TextStyle(fontSize: 25, fontWeight: FontWeight.w900),
                  ),
                ),
                IconButton(
                  tooltip: 'Sobre e ajuda',
                  onPressed: onOpenInfo,
                  icon: const Icon(Icons.help_outline_rounded),
                ),
              ],
            ),
          ),
          Expanded(child: child),
        ],
      ),
    );
  }
}

class _AccountWelcome extends StatelessWidget {
  const _AccountWelcome({
    required this.configured,
    required this.onOpenAuth,
  });

  final bool configured;
  final VoidCallback onOpenAuth;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Center(
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 620),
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
                    colors: [Color(0xFF13C8F4), Color(0xFF7445F5), Color(0xFFE342E8)],
                  ),
                  boxShadow: [
                    BoxShadow(
                      color: const Color(0xFF7445F5).withValues(alpha: 0.22),
                      blurRadius: 24,
                    ),
                  ],
                ),
                child: const Icon(Icons.person_rounded, color: Colors.white, size: 44),
              ),
              const SizedBox(height: 20),
              Text(
                'Uma conta. Duas formas de participar.',
                textAlign: TextAlign.center,
                style: theme.textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.w900),
              ),
              const SizedBox(height: 10),
              Text(
                'Explora e guarda descobertas com a tua conta pessoal. Quando quiseres apresentar os teus projetos, ativa também um perfil de criador.',
                textAlign: TextAlign.center,
                style: theme.textTheme.bodyLarge?.copyWith(
                  color: theme.colorScheme.onSurface.withValues(alpha: 0.64),
                  height: 1.5,
                ),
              ),
              const SizedBox(height: 24),
              if (configured)
                FilledButton.icon(
                  onPressed: onOpenAuth,
                  icon: const Icon(Icons.login_rounded),
                  label: const Text('Entrar ou criar conta'),
                  style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(52)),
                )
              else
                Container(
                  padding: const EdgeInsets.all(15),
                  decoration: BoxDecoration(
                    color: theme.colorScheme.errorContainer,
                    borderRadius: BorderRadius.circular(16),
                  ),
                  child: Text(
                    'O Firebase já está definido no backend, mas esta compilação ainda precisa dos identificadores públicos das aplicações Android e Web para ativar o login.',
                    style: TextStyle(color: theme.colorScheme.onErrorContainer, height: 1.4),
                    textAlign: TextAlign.center,
                  ),
                ),
              const SizedBox(height: 12),
              Text(
                'A conta de criador fica ligada à mesma identidade Firebase. Não é necessário duplicar contas.',
                textAlign: TextAlign.center,
                style: theme.textTheme.bodySmall?.copyWith(
                  color: theme.colorScheme.onSurface.withValues(alpha: 0.5),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _EmailVerificationPanel extends StatelessWidget {
  const _EmailVerificationPanel({
    required this.email,
    required this.busy,
    required this.onResend,
    required this.onCheck,
    required this.onSignOut,
  });

  final String email;
  final bool busy;
  final VoidCallback onResend;
  final VoidCallback onCheck;
  final VoidCallback onSignOut;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Center(
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 560),
        child: Padding(
          padding: const EdgeInsets.all(22),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              const Icon(Icons.mark_email_unread_outlined, size: 58),
              const SizedBox(height: 18),
              Text(
                'Confirma o teu email',
                style: theme.textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.w900),
              ),
              const SizedBox(height: 8),
              Text(
                'Enviámos uma mensagem para $email. Confirma o endereço para sincronizar a conta com o Discover.',
                textAlign: TextAlign.center,
              ),
              const SizedBox(height: 18),
              FilledButton(
                onPressed: busy ? null : onCheck,
                child: const Text('Já confirmei'),
              ),
              TextButton(
                onPressed: busy ? null : onResend,
                child: const Text('Reenviar email'),
              ),
              TextButton(onPressed: onSignOut, child: const Text('Terminar sessão')),
            ],
          ),
        ),
      ),
    );
  }
}

class _AccountErrorPanel extends StatelessWidget {
  const _AccountErrorPanel({
    required this.message,
    required this.onRetry,
    required this.onSignOut,
  });

  final String message;
  final VoidCallback onRetry;
  final VoidCallback onSignOut;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(Icons.cloud_off_rounded, size: 48, color: theme.colorScheme.error),
            const SizedBox(height: 14),
            const Text('A conta Firebase está ativa, mas a sincronização com o Discover falhou.'),
            const SizedBox(height: 8),
            Text(message, textAlign: TextAlign.center, style: theme.textTheme.bodySmall),
            const SizedBox(height: 16),
            FilledButton(onPressed: onRetry, child: const Text('Tentar novamente')),
            TextButton(onPressed: onSignOut, child: const Text('Terminar sessão')),
          ],
        ),
      ),
    );
  }
}

class _AccountInfoTile extends StatelessWidget {
  const _AccountInfoTile({
    required this.icon,
    required this.title,
    required this.subtitle,
    this.action,
  });

  final IconData icon;
  final String title;
  final String subtitle;
  final Widget? action;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(17),
      decoration: BoxDecoration(
        color: theme.colorScheme.surface,
        borderRadius: BorderRadius.circular(19),
        border: Border.all(color: theme.dividerColor),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                width: 42,
                height: 42,
                decoration: BoxDecoration(
                  color: theme.colorScheme.primary.withValues(alpha: 0.1),
                  borderRadius: BorderRadius.circular(13),
                ),
                child: Icon(icon, color: theme.colorScheme.primary),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(title, style: const TextStyle(fontWeight: FontWeight.w800)),
                    const SizedBox(height: 3),
                    Text(subtitle, style: theme.textTheme.bodySmall),
                  ],
                ),
              ),
            ],
          ),
          if (action != null) ...[
            const SizedBox(height: 14),
            action!,
          ],
        ],
      ),
    );
  }
}
