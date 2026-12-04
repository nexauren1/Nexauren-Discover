import 'package:material_ui/material_ui.dart';

class DiscoverInfoPage extends StatelessWidget {
  const DiscoverInfoPage({super.key});

  static const _faqs = <(String, String)>[
    (
      'O que é o Nexauren Discover?',
      'É uma plataforma para descobrir aplicações, ferramentas, websites, jogos, projetos educativos, arte, música, produtos e serviços, e conhecer as pessoas que os criaram.',
    ),
    (
      'Preciso de uma conta para explorar?',
      'A experiência pública foi pensada para permitir explorar sem iniciar sessão. Uma conta será necessária para guardar, comentar, avaliar ou seguir criadores quando essas funções estiverem disponíveis.',
    ),
    (
      'Qual é a diferença entre uma conta pessoal e uma conta de criador?',
      'Uma conta pessoal permite participar na comunidade. Uma conta de criador acrescenta um perfil público e ferramentas para apresentar projetos. A mesma pessoa poderá ativar o perfil de criador sem criar um segundo login.',
    ),
    (
      'Que projetos podem ser apresentados?',
      'Aplicações, software, ferramentas online, websites, jogos, conteúdos educativos, arte, música, livros, vídeo, produtos e serviços que respeitem as regras da comunidade.',
    ),
    (
      'Todas as publicações são aprovadas automaticamente?',
      'Não. As publicações devem passar por verificações de qualidade, segurança e direitos antes de ficarem públicas. O estado de cada submissão será apresentado ao criador.',
    ),
    (
      'O Nexauren Discover garante a segurança de aplicações externas?',
      'Não. Os criadores fornecem as informações e ligações externas. Antes de instalar, comprar ou partilhar dados, confirma o destino, as permissões e as condições do serviço externo.',
    ),
    (
      'Como posso denunciar um projeto?',
      'O sistema de denúncias e pedidos de direitos faz parte do plano de lançamento. Os canais e formulários oficiais serão publicados antes de a plataforma abrir ao público.',
    ),
  ];

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Scaffold(
      appBar: AppBar(title: const Text('Sobre e ajuda')),
      body: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 900),
          child: ListView(
            padding: const EdgeInsets.fromLTRB(20, 16, 20, 40),
            children: [
              Container(
                padding: const EdgeInsets.all(24),
                decoration: BoxDecoration(
                  borderRadius: BorderRadius.circular(26),
                  gradient: const LinearGradient(
                    colors: [
                      Color(0xFF10164B),
                      Color(0xFF42238B),
                      Color(0xFF0C95B8),
                    ],
                    begin: Alignment.topLeft,
                    end: Alignment.bottomRight,
                  ),
                  boxShadow: [
                    BoxShadow(
                      color: const Color(0xFF7445F5).withValues(alpha: 0.2),
                      blurRadius: 25,
                      offset: const Offset(0, 10),
                    ),
                  ],
                ),
                child: const Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'NEXAUREN DISCOVER',
                      style: TextStyle(
                        color: Color(0xFF52DDF7),
                        letterSpacing: 2,
                        fontWeight: FontWeight.w900,
                        fontSize: 11,
                      ),
                    ),
                    SizedBox(height: 14),
                    Text(
                      'Boas ideias merecem ser descobertas.',
                      style: TextStyle(
                        color: Colors.white,
                        fontSize: 25,
                        height: 1.12,
                        fontWeight: FontWeight.w900,
                      ),
                    ),
                    SizedBox(height: 10),
                    Text(
                      'Um espaço para encontrar criações, conhecer os seus autores e dar visibilidade a projetos de qualquer dimensão.',
                      style: TextStyle(color: Colors.white70, height: 1.5),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 26),
              Text(
                'A nossa missão',
                style: theme.textTheme.titleLarge?.copyWith(
                  fontWeight: FontWeight.w900,
                ),
              ),
              const SizedBox(height: 9),
              Text(
                'O Nexauren Discover quer tornar aplicações, ferramentas, websites e outras criações mais fáceis de encontrar. Queremos que estudantes, programadores, artistas, músicos, empreendedores e equipas independentes possam apresentar o seu trabalho num espaço organizado, útil e aberto a diferentes áreas.',
                style: theme.textTheme.bodyLarge?.copyWith(height: 1.6),
              ),
              const SizedBox(height: 28),
              Text(
                'Perguntas frequentes',
                style: theme.textTheme.titleLarge?.copyWith(
                  fontWeight: FontWeight.w900,
                ),
              ),
              const SizedBox(height: 10),
              ..._faqs.map(
                (faq) => Card(
                  margin: const EdgeInsets.only(bottom: 9),
                  elevation: 0,
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(17),
                    side: BorderSide(color: theme.dividerColor),
                  ),
                  child: ExpansionTile(
                    title: Text(
                      faq.$1,
                      style: const TextStyle(fontWeight: FontWeight.w800),
                    ),
                    childrenPadding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
                    expandedCrossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        faq.$2,
                        style: theme.textTheme.bodyMedium?.copyWith(height: 1.5),
                      ),
                    ],
                  ),
                ),
              ),
              const SizedBox(height: 20),
              Text(
                'Regras essenciais da comunidade',
                style: theme.textTheme.titleLarge?.copyWith(
                  fontWeight: FontWeight.w900,
                ),
              ),
              const SizedBox(height: 12),
              const _GuidelineRow(
                icon: Icons.verified_outlined,
                title: 'Sê transparente',
                description: 'Descreve funcionalidades, preços, compatibilidade e disponibilidade com precisão.',
              ),
              const _GuidelineRow(
                icon: Icons.copyright_outlined,
                title: 'Respeita os direitos',
                description: 'Publica apenas conteúdos que criaste ou para os quais tens autorização.',
              ),
              const _GuidelineRow(
                icon: Icons.shield_outlined,
                title: 'Protege a comunidade',
                description: 'Não publiques malware, burlas, phishing, spam ou perfis falsos.',
              ),
              const _GuidelineRow(
                icon: Icons.forum_outlined,
                title: 'Conversa com respeito',
                description: 'Não assedies, ameaces ou exponhas informações privadas de outras pessoas.',
              ),
              const SizedBox(height: 24),
              Container(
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
                      'Privacidade e termos',
                      style: theme.textTheme.titleMedium?.copyWith(
                        fontWeight: FontWeight.w900,
                      ),
                    ),
                    const SizedBox(height: 7),
                    const Text(
                      'A plataforma ainda está em desenvolvimento. A Política de Privacidade, os Termos de Serviço, as regras completas e os contactos oficiais serão publicados antes da abertura pública, depois de confirmarmos os dados de contacto, os prazos de conservação e os serviços efetivamente utilizados.',
                      style: TextStyle(height: 1.5),
                    ),
                    const SizedBox(height: 10),
                    const Text(
                      'Esta informação é preliminar e não substitui os documentos legais finais.',
                      style: TextStyle(fontWeight: FontWeight.w700, fontSize: 12),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 28),
              Center(
                child: Text(
                  'Nexauren Discover · Descobre. Cria. Partilha.',
                  style: theme.textTheme.labelSmall?.copyWith(
                    color: theme.colorScheme.onSurface.withValues(alpha: 0.55),
                    letterSpacing: 0.6,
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

class _GuidelineRow extends StatelessWidget {
  const _GuidelineRow({
    required this.icon,
    required this.title,
    required this.description,
  });

  final IconData icon;
  final String title;
  final String description;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            width: 42,
            height: 42,
            decoration: BoxDecoration(
              color: theme.colorScheme.primary.withValues(alpha: 0.11),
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
                Text(description, style: theme.textTheme.bodySmall?.copyWith(height: 1.45)),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
