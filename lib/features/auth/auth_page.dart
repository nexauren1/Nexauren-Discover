import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/foundation.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/services/discover_api.dart';
import '../../core/services/firebase_auth_service.dart';
import '../../core/services/firebase_runtime_config.dart';

class AuthPage extends StatefulWidget {
  const AuthPage({
    super.key,
    required this.api,
    required this.authService,
  });

  final DiscoverApi api;
  final DiscoverAuthService authService;

  @override
  State<AuthPage> createState() => _AuthPageState();
}

class _AuthPageState extends State<AuthPage> {
  final _formKey = GlobalKey<FormState>();
  final _nameController = TextEditingController();
  final _emailController = TextEditingController();
  final _passwordController = TextEditingController();
  bool _creatingAccount = false;
  bool _busy = false;
  bool _obscurePassword = true;
  String? _message;
  bool _messageIsError = false;

  @override
  void dispose() {
    _nameController.dispose();
    _emailController.dispose();
    _passwordController.dispose();
    super.dispose();
  }

  void _showMessage(String message, {bool isError = false}) {
    if (!mounted) return;
    setState(() {
      _message = message;
      _messageIsError = isError;
    });
  }

  String _friendlyError(Object error) {
    if (error is StateError) return error.message.toString();
    if (error is FirebaseAuthException) {
      switch (error.code) {
        case 'invalid-email':
          return 'O endereço de email não é válido.';
        case 'user-not-found':
        case 'wrong-password':
        case 'invalid-credential':
          return 'Email ou palavra-passe incorretos.';
        case 'email-already-in-use':
          return 'Este email já tem uma conta. Experimenta iniciar sessão.';
        case 'weak-password':
          return 'Escolhe uma palavra-passe mais forte.';
        case 'too-many-requests':
          return 'Muitas tentativas. Aguarda um pouco e tenta novamente.';
        case 'network-request-failed':
          return 'Sem ligação à internet. Verifica os dados móveis ou Wi-Fi.';
        case 'popup-closed-by-user':
          return 'O início de sessão Google foi cancelado.';
        case 'account-exists-with-different-credential':
          return 'Este email já está associado a outro método de autenticação.';
        default:
          return 'Não foi possível autenticar. Código: ${error.code}.';
      }
    }
    return 'Não foi possível concluir a operação. Tenta novamente.';
  }

  Future<void> _syncAndReturn(User user) async {
    await user.reload();
    final refreshed = widget.authService.currentUser;
    if (refreshed == null) {
      _showMessage('A sessão terminou. Inicia sessão novamente.', isError: true);
      return;
    }

    if (!refreshed.emailVerified) {
      await widget.authService.resendVerification(refreshed);
      _showMessage(
        'Enviámos um email de confirmação para ${refreshed.email}. '
        'Confirma o endereço e depois toca em “Já confirmei”.',
      );
      return;
    }

    final token = await refreshed.getIdToken(true);
    if (token == null || token.isEmpty) {
      throw StateError('O Firebase não devolveu um token de sessão.');
    }

    await widget.api.syncCurrentAccount(token);
    if (mounted) Navigator.of(context).pop(true);
  }

  Future<void> _submitEmail() async {
    if (!_formKey.currentState!.validate()) return;
    setState(() {
      _busy = true;
      _message = null;
    });

    try {
      if (_creatingAccount) {
        final credential = await widget.authService.createAccount(
          email: _emailController.text,
          password: _passwordController.text,
        );
        final user = credential.user;
        if (user == null) {\n          throw StateError('A conta foi criada sem uma sessão válida.');\n        }
        final name = _nameController.text.trim();
        if (name.isNotEmpty) await user.updateDisplayName(name);
        await widget.authService.resendVerification(user);
        _showMessage(
          'Conta criada. Enviámos um link de confirmação para ${user.email}. '
          'Confirma o email antes de utilizar as funcionalidades da conta.',
        );
      } else {
        final credential = await widget.authService.signInWithEmail(
          email: _emailController.text,
          password: _passwordController.text,
        );
        final user = credential.user;
        if (user == null) {\n          throw StateError('O Firebase não devolveu uma conta.');\n        }
        await _syncAndReturn(user);
      }
    } catch (error) {
      _showMessage(_friendlyError(error), isError: true);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _signInWithGoogle() async {
    setState(() {
      _busy = true;
      _message = null;
    });
    try {
      final credential = await widget.authService.signInWithGoogle();
      final user = credential.user;
      if (user == null) throw StateError('O Google não devolveu uma conta.');
      await _syncAndReturn(user);
    } catch (error) {
      _showMessage(_friendlyError(error), isError: true);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _sendPasswordReset() async {
    final email = _emailController.text.trim();
    if (email.isEmpty || !email.contains('@')) {
      _showMessage('Escreve primeiro o teu endereço de email.', isError: true);
      return;
    }
    setState(() => _busy = true);
    try {
      await widget.authService.sendPasswordReset(email);
      _showMessage('Enviámos um link para redefinir a tua palavra-passe.');
    } catch (error) {
      _showMessage(_friendlyError(error), isError: true);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _refreshVerification() async {
    setState(() => _busy = true);
    try {
      final user = await widget.authService.reloadCurrentUser();
      await _syncAndReturn(user);
    } catch (error) {
      _showMessage(_friendlyError(error), isError: true);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final currentUser = widget.authService.currentUser;

    return Scaffold(
      backgroundColor: theme.scaffoldBackgroundColor,
      appBar: AppBar(title: const Text('Conta Nexauren Discover')),
      body: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 520),
          child: SingleChildScrollView(
            padding: const EdgeInsets.fromLTRB(22, 18, 22, 32),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Container(
                  padding: const EdgeInsets.all(24),
                  decoration: BoxDecoration(
                    borderRadius: BorderRadius.circular(26),
                    gradient: const LinearGradient(
                      begin: Alignment.topLeft,
                      end: Alignment.bottomRight,
                      colors: [
                        Color(0xFF16BDEB),
                        Color(0xFF7445F5),
                        Color(0xFF9B4BE8),
                      ],
                    ),
                    boxShadow: [
                      BoxShadow(
                        color: const Color(0xFF7445F5).withValues(alpha: 0.2),
                        blurRadius: 28,
                        offset: const Offset(0, 12),
                      ),
                    ],
                  ),
                  child: const Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Icon(Icons.auto_awesome_rounded, color: Colors.white, size: 34),
                      SizedBox(height: 20),
                      Text(
                        'Encontra o teu próximo favorito.',
                        style: TextStyle(
                          color: Colors.white,
                          fontSize: 25,
                          height: 1.15,
                          fontWeight: FontWeight.w900,
                        ),
                      ),
                      SizedBox(height: 8),
                      Text(
                        'Uma conta para explorar. Um perfil de criador quando estiveres pronto.',
                        style: TextStyle(color: Colors.white, height: 1.45),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 24),
                if (currentUser != null && !currentUser.emailVerified)
                  _VerificationCard(
                    email: currentUser.email ?? _emailController.text,
                    busy: _busy,
                    onResend: () async {
                      setState(() => _busy = true);
                      try {
                        await widget.authService.resendVerification(currentUser);
                        _showMessage('Novo email de confirmação enviado.');
                      } catch (error) {
                        _showMessage(_friendlyError(error), isError: true);
                      } finally {
                        if (mounted) setState(() => _busy = false);
                      }
                    },
                    onRefresh: _refreshVerification,
                  ),
                if (currentUser == null || currentUser.emailVerified) ...[
                  OutlinedButton.icon(
                    onPressed: _busy ? null : _signInWithGoogle,
                    icon: const Icon(Icons.account_circle_outlined),
                    label: const Text('Continuar com Google'),
                    style: OutlinedButton.styleFrom(
                      minimumSize: const Size.fromHeight(52),
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(16),
                      ),
                    ),
                  ),
                  const SizedBox(height: 18),
                  Row(
                    children: [
                      const Expanded(child: Divider()),
                      Padding(
                        padding: const EdgeInsets.symmetric(horizontal: 12),
                        child: Text(
                          'OU COM EMAIL',
                          style: theme.textTheme.labelSmall?.copyWith(
                            letterSpacing: 1.2,
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                      ),
                      const Expanded(child: Divider()),
                    ],
                  ),
                  const SizedBox(height: 18),
                  Form(
                    key: _formKey,
                    child: Column(
                      children: [
                        if (_creatingAccount) ...[
                          TextFormField(
                            controller: _nameController,
                            textCapitalization: TextCapitalization.words,
                            decoration: const InputDecoration(
                              labelText: 'Nome de apresentação',
                              prefixIcon: Icon(Icons.badge_outlined),
                            ),
                            validator: (value) {
                              if (_creatingAccount && (value == null || value.trim().length < 2)) {
                                return 'Escreve pelo menos dois caracteres.';
                              }
                              return null;
                            },
                          ),
                          const SizedBox(height: 13),
                        ],
                        TextFormField(
                          controller: _emailController,
                          keyboardType: TextInputType.emailAddress,
                          autofillHints: const [AutofillHints.email],
                          decoration: const InputDecoration(
                            labelText: 'Email',
                            prefixIcon: Icon(Icons.email_outlined),
                          ),
                          validator: (value) {
                            final email = value?.trim() ?? '';
                            if (!email.contains('@') || email.length < 5) {
                              return 'Escreve um endereço de email válido.';
                            }
                            return null;
                          },
                        ),
                        const SizedBox(height: 13),
                        TextFormField(
                          controller: _passwordController,
                          obscureText: _obscurePassword,
                          autofillHints: _creatingAccount
                              ? const [AutofillHints.newPassword]
                              : const [AutofillHints.password],
                          decoration: InputDecoration(
                            labelText: 'Palavra-passe',
                            prefixIcon: const Icon(Icons.lock_outline_rounded),
                            suffixIcon: IconButton(
                              tooltip: _obscurePassword ? 'Mostrar palavra-passe' : 'Ocultar palavra-passe',
                              onPressed: () => setState(() => _obscurePassword = !_obscurePassword),
                              icon: Icon(_obscurePassword ? Icons.visibility_outlined : Icons.visibility_off_outlined),
                            ),
                          ),
                          validator: (value) {
                            if ((value ?? '').length < 6) {
                              return 'A palavra-passe deve ter pelo menos 6 caracteres.';
                            }
                            return null;
                          },
                        ),
                      ],
                    ),
                  ),
                  if (!_creatingAccount)
                    Align(
                      alignment: Alignment.centerRight,
                      child: TextButton(
                        onPressed: _busy ? null : _sendPasswordReset,
                        child: const Text('Esqueci-me da palavra-passe'),
                      ),
                    ),
                  const SizedBox(height: 10),
                  FilledButton(
                    onPressed: _busy ? null : _submitEmail,
                    style: FilledButton.styleFrom(
                      minimumSize: const Size.fromHeight(52),
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(16),
                      ),
                    ),
                    child: _busy
                        ? const SizedBox(
                            width: 21,
                            height: 21,
                            child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white),
                          )
                        : Text(_creatingAccount ? 'Criar conta' : 'Entrar'),
                  ),
                  TextButton(
                    onPressed: _busy
                        ? null
                        : () => setState(() {
                              _creatingAccount = !_creatingAccount;
                              _message = null;
                            }),
                    child: Text(
                      _creatingAccount
                          ? 'Já tenho conta — iniciar sessão'
                          : 'Ainda não tens conta? Criar conta',
                    ),
                  ),
                ],
                if (_message != null) ...[
                  const SizedBox(height: 10),
                  Container(
                    padding: const EdgeInsets.all(14),
                    decoration: BoxDecoration(
                      color: _messageIsError
                          ? theme.colorScheme.errorContainer
                          : theme.colorScheme.secondaryContainer,
                      borderRadius: BorderRadius.circular(15),
                    ),
                    child: Text(
                      _message!,
                      style: TextStyle(
                        color: _messageIsError
                            ? theme.colorScheme.onErrorContainer
                            : theme.colorScheme.onSecondaryContainer,
                        height: 1.4,
                      ),
                    ),
                  ),
                ],
                const SizedBox(height: 18),
                Text(
                  'Ao continuar, aceitas os Termos de Serviço e a Política de Privacidade do Nexauren Discover.',
                  textAlign: TextAlign.center,
                  style: theme.textTheme.bodySmall?.copyWith(
                    color: theme.colorScheme.onSurface.withValues(alpha: 0.55),
                    height: 1.45,
                  ),
                ),
                if (!kIsWeb && !FirebaseRuntimeConfig.hasGoogleAndroidConfiguration)
                  Padding(
                    padding: const EdgeInsets.only(top: 10),
                    child: Text(
                      'O acesso por email estará disponível assim que a configuração Firebase da aplicação for adicionada. O Google no Android também requer o OAuth Web Client ID e a impressão digital SHA-1 configurada no Firebase.',
                      textAlign: TextAlign.center,
                      style: theme.textTheme.bodySmall?.copyWith(
                        color: theme.colorScheme.onSurface.withValues(alpha: 0.52),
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

class _VerificationCard extends StatelessWidget {
  const _VerificationCard({
    required this.email,
    required this.busy,
    required this.onResend,
    required this.onRefresh,
  });

  final String email;
  final bool busy;
  final VoidCallback onResend;
  final VoidCallback onRefresh;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Container(
      padding: const EdgeInsets.all(18),
      decoration: BoxDecoration(
        color: theme.colorScheme.secondaryContainer,
        borderRadius: BorderRadius.circular(18),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Icon(Icons.mark_email_unread_outlined, size: 30),
          const SizedBox(height: 12),
          Text(
            'Confirma o teu email',
            style: theme.textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w900),
          ),
          const SizedBox(height: 6),
          Text('Enviámos uma mensagem para $email. Confirma o endereço para sincronizar a tua conta com o Discover.'),
          const SizedBox(height: 12),
          OutlinedButton(
            onPressed: busy ? null : onResend,
            child: const Text('Reenviar confirmação'),
          ),
          FilledButton(
            onPressed: busy ? null : onRefresh,
            child: const Text('Já confirmei'),
          ),
        ],
      ),
    );
  }
}
