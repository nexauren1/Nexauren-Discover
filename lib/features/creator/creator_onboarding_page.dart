import 'package:firebase_auth/firebase_auth.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/services/discover_api.dart';

class CreatorOnboardingPage extends StatefulWidget {
  const CreatorOnboardingPage({
    super.key,
    required this.api,
    required this.user,
  });

  final DiscoverApi api;
  final User user;

  @override
  State<CreatorOnboardingPage> createState() => _CreatorOnboardingPageState();
}

class _CreatorOnboardingPageState extends State<CreatorOnboardingPage> {
  final _formKey = GlobalKey<FormState>();
  final _name = TextEditingController();
  final _handle = TextEditingController();
  final _headline = TextEditingController();
  final _biography = TextEditingController();
  bool _busy = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _name.text = widget.user.displayName ?? '';
    _handle.text = _suggestHandle(widget.user.displayName ?? widget.user.email?.split('@').first ?? 'creator');
  }

  String _suggestHandle(String value) {
    final normalized = value
        .toLowerCase()
        .replaceAll(RegExp(r'[^a-z0-9]+'), '-')
        .replaceAll(RegExp(r'^-+|-+$'), '');
    return normalized.length < 3 ? 'creator-${normalized.isEmpty ? 'new' : normalized}' : normalized.substring(0, normalized.length.clamp(3, 30).toInt());
  }

  @override
  void dispose() {
    _name.dispose();
    _handle.dispose();
    _headline.dispose();
    _biography.dispose();
    super.dispose();
  }

  Future<void> _createProfile() async {
    if (!_formKey.currentState!.validate()) return;
    setState(() {
      _busy = true;
      _error = null;
    });

    try {
      final token = await widget.user.getIdToken(true);
      if (token == null || token.isEmpty) {
        throw StateError('A sessão expirou. Inicia sessão novamente.');
      }
      await widget.api.createCreatorProfile(token, {
        'public_name': _name.text.trim(),
        'handle': _handle.text.trim().toLowerCase(),
        'account_kind': 'person',
        'headline': _headline.text.trim(),
        'biography': _biography.text.trim(),
        'profile_language': 'pt',
        'visibility': 'public',
        'expertise': <String>[],
      });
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
      appBar: AppBar(title: const Text('Criar perfil de criador')),
      body: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 640),
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(22),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Container(
                  padding: const EdgeInsets.all(22),
                  decoration: BoxDecoration(
                    borderRadius: BorderRadius.circular(24),
                    gradient: const LinearGradient(
                      colors: [Color(0xFF16BDEB), Color(0xFF7445F5), Color(0xFF9B4BE8)],
                    ),
                  ),
                  child: const Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Icon(Icons.palette_outlined, color: Colors.white, size: 34),
                      SizedBox(height: 14),
                      Text(
                        'Apresenta o teu trabalho ao mundo.',
                        style: TextStyle(color: Colors.white, fontSize: 23, fontWeight: FontWeight.w900),
                      ),
                      SizedBox(height: 8),
                      Text(
                        'O teu login continua a ser o mesmo. Vamos apenas criar um perfil público de criador ligado à tua conta pessoal.',
                        style: TextStyle(color: Colors.white, height: 1.45),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 22),
                Form(
                  key: _formKey,
                  child: Column(
                    children: [
                      TextFormField(
                        controller: _name,
                        decoration: const InputDecoration(
                          labelText: 'Nome público',
                          prefixIcon: Icon(Icons.badge_outlined),
                        ),
                        validator: (value) => (value ?? '').trim().isEmpty ? 'Introduz o nome público.' : null,
                      ),
                      const SizedBox(height: 13),
                      TextFormField(
                        controller: _handle,
                        textCapitalization: TextCapitalization.none,
                        decoration: const InputDecoration(
                          labelText: 'Identificador público',
                          prefixIcon: Icon(Icons.alternate_email_rounded),
                          prefixText: '@',
                          helperText: '3–30 caracteres: letras minúsculas, números e hífen.',
                        ),
                        validator: (value) {
                          final handle = (value ?? '').trim();
                          return RegExp(r'^[a-z0-9](?:[a-z0-9-]{1,28}[a-z0-9])
                              ? null
                              : 'Usa 3–30 caracteres, sem espaços ou símbolos especiais.';
                        },
                      ),
                      const SizedBox(height: 13),
                      TextFormField(
                        controller: _headline,
                        maxLength: 120,
                        decoration: const InputDecoration(
                          labelText: 'Título ou especialidade (opcional)',
                          prefixIcon: Icon(Icons.short_text_rounded),
                        ),
                      ),
                      const SizedBox(height: 13),
                      TextFormField(
                        controller: _biography,
                        minLines: 3,
                        maxLines: 5,
                        maxLength: 2400,
                        decoration: const InputDecoration(
                          labelText: 'Apresentação (opcional)',
                          alignLabelWithHint: true,
                          prefixIcon: Icon(Icons.notes_rounded),
                        ),
                      ),
                    ],
                  ),
                ),
                if (_error != null) ...[
                  const SizedBox(height: 12),
                  Text(_error!, style: TextStyle(color: theme.colorScheme.error)),
                ],
                const SizedBox(height: 16),
                FilledButton.icon(
                  onPressed: _busy ? null : _createProfile,
                  icon: _busy
                      ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                      : const Icon(Icons.rocket_launch_rounded),
                  label: Text(_busy ? 'A criar perfil…' : 'Criar perfil de criador'),
                  style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(52)),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
).hasMatch(handle)
                              ? null
                              : 'Usa 3–30 caracteres, sem espaços ou símbolos especiais.';
                        },
                      ),
                      const SizedBox(height: 13),
                      TextFormField(
                        controller: _headline,
                        maxLength: 120,
                        decoration: const InputDecoration(
                          labelText: 'Título ou especialidade (opcional)',
                          prefixIcon: Icon(Icons.short_text_rounded),
                        ),
                      ),
                      const SizedBox(height: 13),
                      TextFormField(
                        controller: _biography,
                        minLines: 3,
                        maxLines: 5,
                        maxLength: 2400,
                        decoration: const InputDecoration(
                          labelText: 'Apresentação (opcional)',
                          alignLabelWithHint: true,
                          prefixIcon: Icon(Icons.notes_rounded),
                        ),
                      ),
                    ],
                  ),
                ),
                if (_error != null) ...[
                  const SizedBox(height: 12),
                  Text(_error!, style: TextStyle(color: theme.colorScheme.error)),
                ],
                const SizedBox(height: 16),
                FilledButton.icon(
                  onPressed: _busy ? null : _createProfile,
                  icon: _busy
                      ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                      : const Icon(Icons.rocket_launch_rounded),
                  label: Text(_busy ? 'A criar perfil…' : 'Criar perfil de criador'),
                  style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(52)),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
