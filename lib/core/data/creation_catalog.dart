import 'package:material_ui/material_ui.dart';

import '../models/creation.dart';

const discoveryCategories = <String>[
  'Todos',
  'Aplicações',
  'Ferramentas',
  'Websites',
  'Jogos',
  'Educação',
  'Design',
  'Arte',
  'Música',
  'Vídeos',
  'Livros',
  'Produtos',
  'Serviços',
  'Outros',
];

const demoCreations = <Creation>[
  Creation(
    id: 'pdf-max',
    name: 'PDF Max',
    tagline: 'Documentos sob controlo.',
    description:
        'Uma ferramenta para ler, organizar, converter e trabalhar com documentos PDF num só lugar. Esta página é uma pré-visualização do espaço que cada criador terá para apresentar a sua criação.',
    category: 'Aplicações',
    creator: 'Nexauren',
    creatorHandle: '@nexauren',
    icon: Icons.picture_as_pdf_rounded,
    colors: [Color(0xFF6B2EF5), Color(0xFFB33BCE)],
    tags: ['PDF', 'Produtividade', 'Documentos'],
    featured: true,
  ),
  Creation(
    id: 'qr-studio',
    name: 'QR Studio',
    tagline: 'Cria e lê códigos com facilidade.',
    description:
        'Uma criação dedicada a gerar, personalizar, ler e organizar códigos QR e códigos de barras. O Discover poderá apresentar aplicações, ferramentas e projetos de qualquer criador.',
    category: 'Ferramentas',
    creator: 'Nexauren',
    creatorHandle: '@nexauren',
    icon: Icons.qr_code_2_rounded,
    colors: [Color(0xFF075BCA), Color(0xFF12BCE8)],
    tags: ['QR Code', 'Códigos de barras', 'Utilitários'],
    featured: true,
  ),
  Creation(
    id: 'image-tools',
    name: 'Image Tools',
    tagline: 'Ferramentas para trabalhar imagens.',
    description:
        'Um conjunto de ferramentas para editar, redimensionar e preparar imagens. Cada publicação poderá incluir descrição, galeria, ligações, ficheiros e documentação.',
    category: 'Ferramentas',
    creator: 'Nexauren',
    creatorHandle: '@nexauren',
    icon: Icons.image_rounded,
    colors: [Color(0xFFB33BCE), Color(0xFFEC5A92)],
    tags: ['Imagem', 'Edição', 'Design'],
    featured: true,
  ),
  Creation(
    id: 'music-player',
    name: 'Music Player',
    tagline: 'A tua música num só espaço.',
    description:
        'Um leitor de música pensado para uma experiência simples e organizada. A página de detalhe foi desenhada para mostrar informações, funcionalidades e avaliações reais quando estiverem disponíveis.',
    category: 'Música',
    creator: 'Nexauren',
    creatorHandle: '@nexauren',
    icon: Icons.graphic_eq_rounded,
    colors: [Color(0xFF1747B8), Color(0xFF713BDF)],
    tags: ['Áudio', 'Música', 'Leitor'],
    featured: true,
  ),
  Creation(
    id: 'chemmaster',
    name: 'ChemMaster',
    tagline: 'Aprender química, passo a passo.',
    description:
        'Uma proposta educativa para estudar química, consultar conteúdos e praticar com exercícios e ferramentas científicas. O catálogo poderá receber projetos educativos de diferentes autores.',
    category: 'Educação',
    creator: 'Nexauren',
    creatorHandle: '@nexauren',
    icon: Icons.science_rounded,
    colors: [Color(0xFF087F83), Color(0xFF19B7C8)],
    tags: ['Química', 'Estudo', 'Ciência'],
    featured: false,
  ),
  Creation(
    id: 'audio-lab',
    name: 'Audio Lab',
    tagline: 'Um espaço de ferramentas de áudio.',
    description:
        'Um conceito de caixa de ferramentas de áudio. No Discover, projetos em desenvolvimento também poderão ter uma página própria e indicar claramente o seu estado.',
    category: 'Ferramentas',
    creator: 'Nexauren',
    creatorHandle: '@nexauren',
    icon: Icons.multitrack_audio_rounded,
    colors: [Color(0xFF4433A8), Color(0xFF147FC3)],
    tags: ['Áudio', 'Ferramentas', 'Criatividade'],
    featured: false,
  ),
];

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

List<Creation> searchCreations(String query, {List<Creation>? source}) {
  final creations = source ?? demoCreations;
  final normalized = _normalizeSearchText(query);
  if (normalized.isEmpty) return creations;

  return creations.where((creation) {
    final searchable = _normalizeSearchText([
      creation.name,
      creation.tagline,
      creation.description,
      creation.category,
      creation.creator,
      ...creation.tags,
    ].join(' '));
    return searchable.contains(normalized);
  }).toList();
}
