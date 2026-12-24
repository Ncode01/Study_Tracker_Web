import 'package:material_ui/material_ui.dart';

import '../data/workspace_controller.dart';
import '../theme/paper_widgets.dart';
import '../theme/trululu_theme.dart';

/// Screen 2: Sign In — matches `screens/sign-in/SignIn.html`.
class SignInScreen extends StatefulWidget {
  const SignInScreen({super.key});

  @override
  State<SignInScreen> createState() => _SignInScreenState();
}

class _SignInScreenState extends State<SignInScreen> {
  final _usernameCtrl = TextEditingController(text: 'nadula');
  final _passwordCtrl = TextEditingController();
  bool _obscure = true;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      final ctrl = WorkspaceScope.of(context);
      if (ctrl.username.isNotEmpty) {
        _usernameCtrl.text = ctrl.username;
      }
    });
  }

  @override
  void dispose() {
    _usernameCtrl.dispose();
    _passwordCtrl.dispose();
    super.dispose();
  }

  Future<void> _submitCloud() async {
    final ctrl = WorkspaceScope.of(context);
    await ctrl.signInCloud(_usernameCtrl.text, _passwordCtrl.text);
  }

  Future<void> _openLocal() async {
    final ctrl = WorkspaceScope.of(context);
    await ctrl.openLocalWorkspace(_usernameCtrl.text);
  }

  @override
  Widget build(BuildContext context) {
    final c = context.trululu;
    final ctrl = WorkspaceScope.of(context);

    return Scaffold(
      body: NotebookGridBackground(
        child: SafeArea(
          child: Center(
            child: SingleChildScrollView(
              padding: const EdgeInsets.symmetric(
                horizontal: TrululuSpacing.pageMargin,
                vertical: TrululuSpacing.xl,
              ),
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 384),
                child: PaperCard(
                  padding: const EdgeInsets.all(TrululuSpacing.xl),
                  radius: TrululuSpacing.radiusLg,
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      // Header: Trululu ♡ + waving Flork doodle
                      Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  'Trululu ♡',
                                  style: TrululuTypography.display(context),
                                ),
                                const SizedBox(height: 4),
                                Text(
                                  'A/L 2028 study notebook',
                                  style: TrululuTypography.labelSm(context),
                                ),
                              ],
                            ),
                          ),
                          const SizedBox(width: TrululuSpacing.md),
                          const FlorkSketch(
                            assetPath: 'assets/images/sketch_flork_wave.jpg',
                            size: 64,
                          ),
                        ],
                      ),

                      if (ctrl.authError != null) ...[
                        const SizedBox(height: TrululuSpacing.lg),
                        Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: TrululuSpacing.md,
                            vertical: TrululuSpacing.sm,
                          ),
                          decoration: BoxDecoration(
                            color: c.surfaceContainer,
                            borderRadius:
                                BorderRadius.circular(TrululuSpacing.radiusMd),
                            border: Border.all(color: c.error),
                          ),
                          child: Row(
                            children: [
                              Icon(Icons.error_outline,
                                  size: 18, color: c.error),
                              const SizedBox(width: TrululuSpacing.sm),
                              Expanded(
                                child: Text(
                                  ctrl.authError!,
                                  style: TrululuTypography.labelSm(
                                    context,
                                    color: c.error,
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ),
                      ],

                      const SizedBox(height: TrululuSpacing.lg),
                      Text(
                        'Username',
                        style: TrululuTypography.labelSm(
                          context,
                          color: c.onSurface,
                        ),
                      ),
                      const SizedBox(height: 4),
                      TextField(
                        controller: _usernameCtrl,
                        textInputAction: TextInputAction.next,
                        autocorrect: false,
                        style: TrululuTypography.bodyMd(context),
                        decoration: const InputDecoration(
                          hintText: 'nadula or hesara',
                        ),
                      ),

                      const SizedBox(height: TrululuSpacing.md),
                      Text(
                        'Password',
                        style: TrululuTypography.labelSm(
                          context,
                          color: c.onSurface,
                        ),
                      ),
                      const SizedBox(height: 4),
                      TextField(
                        controller: _passwordCtrl,
                        obscureText: _obscure,
                        textInputAction: TextInputAction.done,
                        onSubmitted: (_) => _submitCloud(),
                        style: TrululuTypography.bodyMd(context),
                        decoration: InputDecoration(
                          hintText: 'Enter workspace password',
                          suffixIcon: IconButton(
                            tooltip:
                                _obscure ? 'Show password' : 'Hide password',
                            icon: Icon(
                              _obscure
                                  ? Icons.visibility_outlined
                                  : Icons.visibility_off_outlined,
                              size: 20,
                              color: c.onSurfaceVariant,
                            ),
                            onPressed: () =>
                                setState(() => _obscure = !_obscure),
                          ),
                        ),
                      ),

                      const SizedBox(height: TrululuSpacing.lg),
                      SizedBox(
                        height: 48,
                        child: FilledButton(
                          onPressed: ctrl.loading ? null : _submitCloud,
                          style: FilledButton.styleFrom(
                            backgroundColor: c.primary,
                            foregroundColor: c.onPrimary,
                            shape: RoundedRectangleBorder(
                              borderRadius: BorderRadius.circular(
                                  TrululuSpacing.radiusMd),
                            ),
                          ),
                          child: ctrl.loading
                              ? SizedBox(
                                  width: 20,
                                  height: 20,
                                  child: CircularProgressIndicator(
                                    strokeWidth: 2,
                                    color: c.onPrimary,
                                  ),
                                )
                              : Text(
                                  'Sign in',
                                  style: TrululuTypography.labelLg(
                                    context,
                                    color: c.onPrimary,
                                  ),
                                ),
                        ),
                      ),

                      const SizedBox(height: TrululuSpacing.sm),
                      SizedBox(
                        height: 44,
                        child: OutlinedButton.icon(
                          onPressed: ctrl.loading ? null : _openLocal,
                          icon: Icon(Icons.menu_book_outlined,
                              size: 18, color: c.primary),
                          style: OutlinedButton.styleFrom(
                            foregroundColor: c.primary,
                            side: BorderSide(color: c.outline),
                            backgroundColor: c.surface,
                            shape: RoundedRectangleBorder(
                              borderRadius: BorderRadius.circular(
                                  TrululuSpacing.radiusMd),
                            ),
                          ),
                          label: Text(
                            ctrl.firebaseReady
                                ? 'Open local offline notebook'
                                : 'Open local notebook',
                            style: TrululuTypography.labelSm(
                              context,
                              color: c.onSurface,
                            ),
                          ),
                        ),
                      ),

                      if (!ctrl.firebaseReady) ...[
                        const SizedBox(height: TrululuSpacing.sm),
                        Text(
                          'Cloud sync activates when built with --dart-define Firebase config.',
                          textAlign: TextAlign.center,
                          style: TrululuTypography.labelSm(context),
                        ),
                      ],
                      const SizedBox(height: TrululuSpacing.sm),
                      Text(
                        'Cached records are readable offline. Saving requires a connection. Your focus timer runs locally.',
                        textAlign: TextAlign.center,
                        style: TrululuTypography.labelSm(context),
                      ),

                      const SizedBox(height: TrululuSpacing.lg),
                      Divider(color: c.outlineVariant),
                      const SizedBox(height: TrululuSpacing.sm),
                      Wrap(
                        alignment: WrapAlignment.spaceBetween,
                        spacing: 8,
                        runSpacing: 4,
                        children: [
                          Text(
                            'Private owner workspace',
                            style: TrululuTypography.monoSm(context),
                          ),
                          Text(
                            'Asia/Colombo',
                            style: TrululuTypography.monoSm(context),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
