import 'dart:async';
import 'dart:convert';
import 'dart:math';

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

part 'admin.dart';
part 'cover_locator.dart';
part 'live_catalog.dart';
part 'tempered_glass_locator.dart';

void main() => runApp(const MobitechApp());

const _background = Color(0xff101012);
const _panel = Color(0xff19191c);
const _border = Color(0xff343438);
const _muted = Color(0xffb6b4bf);
const _gold = Color(0xffffc20e);
const appVersion = '1.2.7';

bool isNewerAppVersion(String latest, String current) {
  List<int> parse(String raw) {
    final cleaned = raw.trim().replaceFirst(RegExp(r'^[vV]'), '').split('+').first;
    return cleaned
        .split('.')
        .map((part) => int.tryParse(part.replaceAll(RegExp(r'[^0-9]'), '')) ?? 0)
        .toList();
  }

  final a = parse(latest);
  final b = parse(current);
  final len = max(a.length, b.length);
  for (var i = 0; i < len; i++) {
    final av = i < a.length ? a[i] : 0;
    final bv = i < b.length ? b[i] : 0;
    if (av != bv) return av > bv;
  }
  return false;
}

class AppUpdateInfo {
  const AppUpdateInfo({
    required this.version,
    required this.downloadUrl,
    this.notes = '',
  });
  final String version;
  final String downloadUrl;
  final String notes;
}

String rupees(int paise) =>
    '₹${paise ~/ 100}${paise % 100 == 0 ? '' : '.${(paise % 100).toString().padLeft(2, '0')}'}';

class MobitechApp extends StatelessWidget {
  const MobitechApp({super.key});

  @override
  Widget build(BuildContext context) => MaterialApp(
    title: 'Jamal Mobitech POS',
    debugShowCheckedModeBanner: false,
    theme: ThemeData(
      brightness: Brightness.dark,
      scaffoldBackgroundColor: _background,
      colorScheme: const ColorScheme.dark(
        primary: _gold,
        onPrimary: Color(0xff271900),
        surface: _panel,
        outline: _border,
      ),
      appBarTheme: const AppBarTheme(
        backgroundColor: _background,
        surfaceTintColor: Colors.transparent,
        elevation: 0,
      ),
      cardTheme: CardThemeData(
        color: _panel,
        surfaceTintColor: Colors.transparent,
        elevation: 0,
        shape: RoundedRectangleBorder(
          side: const BorderSide(color: _border),
          borderRadius: BorderRadius.circular(6),
        ),
      ),
      dialogTheme: DialogThemeData(
        backgroundColor: _panel,
        surfaceTintColor: Colors.transparent,
        shape: RoundedRectangleBorder(
          side: const BorderSide(color: _border),
          borderRadius: BorderRadius.circular(6),
        ),
      ),
      inputDecorationTheme: InputDecorationTheme(
        border: OutlineInputBorder(borderRadius: BorderRadius.circular(6)),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(6),
          borderSide: const BorderSide(color: _border),
        ),
        fillColor: _panel,
        filled: true,
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          minimumSize: const Size(48, 48),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(6),
          ),
          textStyle: const TextStyle(fontSize: 14, fontWeight: FontWeight.w700),
        ),
      ),
    ),
    home: const DemoSignIn(
      liveCatalog: bool.fromEnvironment('POS_LIVE_CATALOG'),
    ),
  );
}

class DemoSignIn extends StatefulWidget {
  const DemoSignIn({super.key, this.liveCatalog = false});
  final bool liveCatalog;

  @override
  State<DemoSignIn> createState() => _DemoSignInState();
}

class _DemoSignInState extends State<DemoSignIn> {
  final store = DemoStore();
  final username = TextEditingController();
  final password = TextEditingController();
  String? error;
  bool signedOut = false;
  bool revealPassword = false;
  bool signingIn = false;
  bool restoring = false;

  @override
  void initState() {
    super.initState();
    if (widget.liveCatalog) {
      unawaited(_restoreSavedSession());
    }
  }

  Future<void> _restoreSavedSession() async {
    setState(() => restoring = true);
    try {
      final prefs = await SharedPreferences.getInstance();
      final lastUser = prefs.getString('jm_pos_last_username');
      if (lastUser != null && lastUser.isNotEmpty && username.text.isEmpty) {
        username.text = lastUser;
      }
      const origin = String.fromEnvironment('POS_API_ORIGIN');
      final api = LiveCatalogApi(
        http.Client(),
        kIsWeb ? Uri.base : Uri.parse(origin),
      );
      try {
        final user = await api.restoreSession();
        if (!mounted || user == null) {
          api.close();
          return;
        }
        setState(() => restoring = false);
        await Navigator.of(context).push(
          MaterialPageRoute<void>(
            builder: (_) => LiveCatalogPage(api: api, user: user),
          ),
        );
        if (mounted) setState(() => signedOut = true);
      } finally {
        api.close();
      }
    } catch (_) {
      // Ignore restore errors and fall back to manual sign-in.
    } finally {
      if (mounted) setState(() => restoring = false);
    }
  }

  @override
  void dispose() {
    username.dispose();
    password.dispose();
    super.dispose();
  }

  Future<void> signIn() async {
    if (widget.liveCatalog) {
      if (signingIn) return;
      setState(() {
        signingIn = true;
        error = null;
        signedOut = false;
      });
      try {
        const origin = String.fromEnvironment('POS_API_ORIGIN');
        final api = LiveCatalogApi(
          http.Client(),
          kIsWeb ? Uri.base : Uri.parse(origin),
        );
        try {
          final user = await api.signIn(username.text.trim(), password.text);
          if (!mounted) return;
          password.clear();
          setState(() => revealPassword = false);
          await Navigator.of(context).push(
            MaterialPageRoute<void>(
              builder: (_) => LiveCatalogPage(api: api, user: user),
            ),
          );
          if (mounted) setState(() => signedOut = true);
        } finally {
          api.close();
        }
      } on PosApiException catch (failure) {
        if (mounted) setState(() => error = failure.message);
      } finally {
        if (mounted) setState(() => signingIn = false);
      }
      return;
    }
    final account = store.staff
        .where(
          (staff) =>
              staff.username.toLowerCase() ==
              username.text.trim().toLowerCase(),
        )
        .firstOrNull;
    if (account == null ||
        !account.active ||
        account.password != password.text) {
      setState(() {
        error = 'Invalid username or password, or this account is disabled.';
        signedOut = false;
      });
      return;
    }
    password.clear();
    setState(() {
      error = null;
      signedOut = false;
      revealPassword = false;
    });
    await Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => Register(store: store, account: account),
      ),
    );
    if (mounted) setState(() => signedOut = true);
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(
      title: const _Brand(),
      bottom: signedOut
          ? _SessionNotice(
              message: 'Signed out.',
              onDismiss: () => setState(() => signedOut = false),
            )
          : const PreferredSize(
              preferredSize: Size.fromHeight(1),
              child: Divider(height: 1, color: _gold),
            ),
    ),
    body: SafeArea(
      child: Center(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(16),
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 420),
            child: _adminSection(context, '', [
              Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  const Align(child: _MobitechMark(size: 68)),
                  const SizedBox(height: 16),
                  Text(
                    '${store.storeName} POS',
                    textAlign: TextAlign.center,
                    style: const TextStyle(
                      fontSize: 24,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                  const SizedBox(height: 8),
                  const Text(
                    'Sign in with your staff credentials to access billing and stock.',
                    textAlign: TextAlign.center,
                    style: TextStyle(color: _muted),
                  ),
                  const SizedBox(height: 18),
                  AutofillGroup(
                    child: Column(
                      children: [
                        TextField(
                          controller: username,
                          autofillHints: const [AutofillHints.username],
                          textInputAction: TextInputAction.next,
                          decoration: const InputDecoration(
                            labelText: 'Username',
                            hintText: 'Enter username',
                          ),
                        ),
                        const SizedBox(height: 12),
                        TextField(
                          controller: password,
                          obscureText: !revealPassword,
                          autofillHints: const [AutofillHints.password],
                          onSubmitted: (_) => signIn(),
                          decoration: InputDecoration(
                            labelText: 'Password',
                            hintText: 'Enter password',
                            suffixIcon: IconButton(
                              tooltip: revealPassword
                                  ? 'Hide password'
                                  : 'Show password',
                              onPressed: () => setState(
                                () => revealPassword = !revealPassword,
                              ),
                              icon: Icon(
                                revealPassword
                                    ? Icons.visibility_off_outlined
                                    : Icons.visibility_outlined,
                              ),
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                  if (error != null)
                    Padding(
                      padding: const EdgeInsets.only(top: 12),
                      child: Text(
                        error!,
                        style: TextStyle(
                          color: Theme.of(context).colorScheme.error,
                        ),
                      ),
                    ),
                  const SizedBox(height: 16),
                  FilledButton.icon(
                    onPressed: signingIn ? null : signIn,
                    icon: const Icon(Icons.lock_outline, size: 18),
                    label: Text(signingIn ? 'Signing in…' : 'Sign In'),
                  ),
                  const SizedBox(height: 14),
                  Text(
                    widget.liveCatalog
                        ? 'Use the same staff account as on the website.'
                        : 'Demo accounts: admin or executive\nDemo password: demo1234',
                    textAlign: TextAlign.center,
                    style: TextStyle(color: _muted, fontSize: 12),
                  ),
                ],
              ),
            ]),
          ),
        ),
      ),
    ),
  );
}

class _MobitechMark extends StatelessWidget {
  const _MobitechMark({required this.size});
  final double size;

  @override
  Widget build(BuildContext context) => ClipRRect(
    borderRadius: BorderRadius.circular(size / 4),
    child: SizedBox.square(
      dimension: size,
      child: FittedBox(
        child: SizedBox.square(
          dimension: 368,
          child: Stack(
            children: [
              Positioned(
                left: -310,
                top: -280,
                width: 1024,
                height: 1536,
                child: Image.asset(
                  'assets/mobitech-brand.png',
                  excludeFromSemantics: true,
                ),
              ),
            ],
          ),
        ),
      ),
    ),
  );
}

class _Brand extends StatelessWidget {
  const _Brand();
  @override
  Widget build(BuildContext context) => const Row(
    mainAxisSize: MainAxisSize.min,
    children: [
      _MobitechMark(size: 34),
      SizedBox(width: 8),
      Text.rich(
        TextSpan(
          text: 'MOBI',
          children: [
            TextSpan(
              text: 'TECH',
              style: TextStyle(color: _gold),
            ),
          ],
        ),
        style: TextStyle(fontSize: 18, fontWeight: FontWeight.w900),
      ),
    ],
  );
}

class _SessionNotice extends StatelessWidget implements PreferredSizeWidget {
  const _SessionNotice({
    required this.message,
    required this.onDismiss,
    this.success = false,
    this.compact = false,
  });
  final String message;
  final bool success;
  final bool compact;
  final VoidCallback onDismiss;
  @override
  Size get preferredSize => const Size.fromHeight(58);

  @override
  Widget build(BuildContext context) => Semantics(
    liveRegion: true,
    child: Container(
      margin: compact
          ? EdgeInsets.zero
          : const EdgeInsets.fromLTRB(12, 0, 12, 8),
      padding: EdgeInsets.only(left: compact ? 8 : 12),
      decoration: BoxDecoration(
        color: success ? const Color(0xff102419) : const Color(0xff07192d),
        border: Border.all(
          color: success ? const Color(0xff28513a) : const Color(0xff244166),
        ),
        borderRadius: BorderRadius.circular(6),
      ),
      child: Row(
        children: [
          Icon(
            success ? Icons.check_circle_outline : Icons.info_outline,
            size: compact ? 15 : 19,
            color: success ? const Color(0xff9ae5b7) : const Color(0xff9bc9ff),
          ),
          SizedBox(width: compact ? 5 : 10),
          Expanded(
            child: Text(
              message,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(
                fontSize: compact ? 12 : 14,
                fontWeight: FontWeight.w600,
              ),
            ),
          ),
          IconButton(
            tooltip: 'Dismiss status',
            onPressed: onDismiss,
            icon: Icon(Icons.close, size: compact ? 16 : 18),
          ),
        ],
      ),
    ),
  );
}

enum Rate {
  noWarranty('No warranty'),
  warranty('Warranty'),
  cost('Cost price');

  const Rate(this.label);
  final String label;
}

class Product {
  const Product(
    this.code,
    this.name,
    this.category,
    this.stock,
    this.buy, {
    this.noWarrantyPrice,
    this.warrantyPrice,
    this.serverId,
    this.customNoWarrantyPrice,
    this.customWarrantyPrice,
  });
  final String code, name, category;
  final int stock, buy;
  final int? noWarrantyPrice, warrantyPrice, serverId;
  final int? customNoWarrantyPrice, customWarrantyPrice;

  int price(Rate rate) => switch (rate) {
    Rate.noWarranty => noWarrantyPrice ?? buy * 2,
    Rate.warranty => warrantyPrice ?? buy * 3,
    Rate.cost => buy,
  };
}

const products = [
  Product('EP55', 'Wired earphones', 'Audio', 6, 5500),
  Product('USB20', 'USB-C cable', 'Cables', 12, 4000),
  Product('CH90', '90W wall charger', 'Chargers', 3, 35000),
  Product('STAND', 'Tablet stand', 'Accessories', 0, 60000),
];

int? parseRupees(String value) {
  final parts = value.trim().split('.');
  if (!RegExp(r'^\d{1,8}(\.\d{1,2})?$').hasMatch(value.trim())) return null;
  return int.parse(parts.first) * 100 +
      (parts.length == 2 ? int.parse(parts.last.padRight(2, '0')) : 0);
}

bool matchesProduct(Product product, String input) {
  final query = input.trim().toLowerCase();
  return product.name.toLowerCase().contains(query) ||
      product.code.toLowerCase().contains(query);
}

class ProductSuggestions extends StatelessWidget {
  const ProductSuggestions({
    super.key,
    required this.catalog,
    required this.query,
    required this.onSelect,
  });
  final Iterable<Product> catalog;
  final String query;
  final ValueChanged<Product> onSelect;

  @override
  Widget build(BuildContext context) {
    if (query.trim().isEmpty) return const SizedBox.shrink();
    final matches = catalog
        .where((product) => matchesProduct(product, query))
        .toList();
    if (matches.isEmpty) return const SizedBox.shrink();
    return Card(
      child: SizedBox(
        width: 360,
        height: matches.length > 3 ? 192 : matches.length * 64.0,
        child: ListView.builder(
          primary: false,
          padding: EdgeInsets.zero,
          itemExtent: 64,
          itemCount: matches.length,
          itemBuilder: (context, index) {
            final product = matches[index];
            return ListTile(
              title: Text(
                product.name,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
              ),
              subtitle: Text(product.code),
              onTap: () => onSelect(product),
            );
          },
        ),
      ),
    );
  }
}

class SaleLine {
  SaleLine(Product this.product, this.rate, this.unitPrice, this.quantity)
    : name = product.name,
      buyPrice = product.buy;

  const SaleLine.custom(
    this.name,
    this.rate,
    this.unitPrice,
    this.quantity,
    this.buyPrice,
  ) : product = null;

  final Product? product;
  final String name;
  final int? buyPrice;
  final Rate? rate;
  final int unitPrice, quantity;
  int get amount => unitPrice * quantity;
}

class Register extends StatefulWidget {
  const Register({
    super.key,
    required this.store,
    required this.account,
    this.onLogout,
  });
  final DemoStore store;
  final DemoStaff account;
  final VoidCallback? onLogout;
  bool get isAdmin => account.isAdmin;

  @override
  State<Register> createState() => _RegisterState();
}

class _RegisterState extends State<Register> {
  final lines = <SaleLine>[];
  Map<String, int> get sold => widget.store.sold;
  String query = '', category = 'All';
  bool inStockOnly = false;
  bool showBuyPrice = false;
  String coverLocateQuery = '';
  final searchController = TextEditingController();
  final searchFocus = FocusNode();
  String customer = '', phone = '';
  int tab = 0;
  bool showSignIn = true;
  Timer? signInNoticeTimer;
  AppUpdateInfo? availableUpdate;
  bool updateDismissed = false;

  @override
  void initState() {
    super.initState();
    signInNoticeTimer = Timer(const Duration(seconds: 5), dismissSignInNotice);
    if (widget.store.liveApi != null) {
      unawaited(_checkForAppUpdate());
    }
  }

  Future<void> _checkForAppUpdate({bool interactive = false}) async {
    try {
      final response = await http
          .get(
            Uri.parse(
              'https://api.github.com/repos/AbhiMa09/jamal-mobitech-pos/releases/latest',
            ),
            headers: const {
              'Accept': 'application/vnd.github+json',
              'User-Agent': 'Jamal-Mobitech-POS',
            },
          )
          .timeout(const Duration(seconds: 10));
      if (!mounted) return;
      if (response.statusCode != 200) {
        if (interactive) {
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(
              content: Text(
                'Could not check for updates (HTTP ${response.statusCode}).',
              ),
            ),
          );
        }
        return;
      }
      final data = jsonDecode(utf8.decode(response.bodyBytes));
      if (data is! Map) return;
      final tag = data['tag_name']?.toString() ?? '';
      if (tag.isEmpty || !isNewerAppVersion(tag, appVersion)) {
        if (interactive) {
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(
              content: Text('You are on the latest version (v$appVersion).'),
            ),
          );
        }
        return;
      }
      String downloadUrl = data['html_url']?.toString() ?? '';
      final assets = data['assets'];
      if (assets is List) {
        for (final asset in assets) {
          if (asset is Map) {
            final name = asset['name']?.toString().toLowerCase() ?? '';
            final url = asset['browser_download_url']?.toString() ?? '';
            if (name.endsWith('.apk') && url.isNotEmpty) {
              downloadUrl = url;
              break;
            }
          }
        }
      }
      if (downloadUrl.isEmpty || !mounted) return;
      final update = AppUpdateInfo(
        version: tag,
        downloadUrl: downloadUrl,
        notes: data['body']?.toString().trim() ?? '',
      );
      setState(() {
        availableUpdate = update;
        if (interactive) updateDismissed = false;
      });
      if (interactive) {
        await _showUpdateSheet(update);
      }
    } catch (_) {
      if (interactive && mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Update check failed. Check internet and try again.'),
          ),
        );
      }
    }
  }

  Future<void> _showUpdateSheet(AppUpdateInfo update) async {
    HapticFeedback.selectionClick();
    await showModalBottomSheet<void>(
      context: context,
      showDragHandle: true,
      backgroundColor: _panel,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (sheetContext) => SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(
                'Update available · ${update.version}',
                style: const TextStyle(
                  fontSize: 18,
                  fontWeight: FontWeight.w800,
                  color: _gold,
                ),
              ),
              const SizedBox(height: 6),
              Text(
                'Installed: v$appVersion',
                style: const TextStyle(color: _muted, fontSize: 13),
              ),
              if (update.notes.isNotEmpty) ...[
                const SizedBox(height: 10),
                ConstrainedBox(
                  constraints: const BoxConstraints(maxHeight: 160),
                  child: SingleChildScrollView(
                    child: Text(
                      update.notes,
                      style: const TextStyle(fontSize: 13),
                    ),
                  ),
                ),
              ],
              const SizedBox(height: 14),
              FilledButton.icon(
                style: FilledButton.styleFrom(
                  minimumSize: const Size.fromHeight(52),
                ),
                onPressed: () async {
                  await Clipboard.setData(
                    ClipboardData(text: update.downloadUrl),
                  );
                  if (sheetContext.mounted) {
                    Navigator.pop(sheetContext);
                  }
                  if (!mounted) return;
                  ScaffoldMessenger.of(context).showSnackBar(
                    const SnackBar(
                      content: Text(
                        'APK download link copied! Paste in browser to install.',
                      ),
                    ),
                  );
                },
                icon: const Icon(Icons.system_update_alt),
                label: const Text('Copy APK Download Link'),
              ),
              const SizedBox(height: 6),
              TextButton(
                style: TextButton.styleFrom(minimumSize: const Size(48, 48)),
                onPressed: () {
                  setState(() => updateDismissed = true);
                  Navigator.pop(sheetContext);
                },
                child: const Text('Remind me later'),
              ),
            ],
          ),
        ),
      ),
    );
  }

  @override
  void dispose() {
    signInNoticeTimer?.cancel();
    searchController.dispose();
    searchFocus.dispose();
    super.dispose();
  }

  void dismissSignInNotice() {
    signInNoticeTimer?.cancel();
    setState(() => showSignIn = false);
  }

  int count(Product product) => lines
      .where((line) => line.product?.code == product.code)
      .fold(0, (total, line) => total + line.quantity);

  int available(Product product) =>
      product.stock - (sold[product.code] ?? 0) - count(product);

  void quickAdd(Product product, Rate rate) {
    if (!widget.store.canSell || available(product) <= 0) return;
    HapticFeedback.selectionClick();
    setState(() {
      lines.add(SaleLine(product, rate, product.price(rate), 1));
    });
  }

  String? _rackCodeOf(Product product) {
    final m = RegExp(r'\((L\d+-R\d+)\)').firstMatch(product.name);
    return m?.group(1);
  }

  String _cleanProductTitle(Product product) =>
      product.name.replaceAll(RegExp(r'\s*\(L\d+-R\d+\)'), '').trim();

  Future<void> _openMoreSheet() async {
    HapticFeedback.selectionClick();
    await showModalBottomSheet<void>(
      context: context,
      showDragHandle: true,
      backgroundColor: _panel,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(6)),
      ),
      builder: (sheetContext) => SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              for (final (idx, title, sub, icon) in [
                (2, 'Business Stats', 'Revenue, profit & expenses', Icons.bar_chart),
                (4, 'Sales & Profit Logs', 'Registered bills & CSV export', Icons.receipt_long_outlined),
                (1, 'Customer Dues', 'Pending balances & settlements', Icons.account_balance_wallet_outlined),
                (5, 'Staff & App Settings', 'Pricing rules, staff & updates', Icons.settings_outlined),
              ])
                ListTile(
                  leading: Icon(icon, color: tab == idx ? _gold : _muted),
                  title: Text(
                    title,
                    style: TextStyle(
                      fontWeight: FontWeight.w700,
                      color: tab == idx ? _gold : Colors.white,
                    ),
                  ),
                  subtitle: Text(sub, style: const TextStyle(color: _muted, fontSize: 12)),
                  onTap: () {
                    Navigator.pop(sheetContext);
                    if (tab == idx) return;
                    setState(() => tab = idx);
                    unawaited(refreshLive());
                  },
                ),
            ],
          ),
        ),
      ),
    );
  }

  Future<void> choosePrice(Product product, {bool custom = false}) async {
    HapticFeedback.selectionClick();
    final rate = custom
        ? null
        : await showModalBottomSheet<Rate>(
            context: context,
            showDragHandle: true,
            backgroundColor: _panel,
            shape: const RoundedRectangleBorder(
              borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
            ),
            builder: (context) => SafeArea(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Text(
                      product.name,
                      style: const TextStyle(
                        fontSize: 17,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                    const SizedBox(height: 10),
                    for (final rate in Rate.values)
                      Padding(
                        padding: const EdgeInsets.only(bottom: 8),
                        child: ListTile(
                          minTileHeight: 54,
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(6),
                            side: const BorderSide(color: _border),
                          ),
                          tileColor: _background,
                          title: Text(
                            rate.label,
                            style: const TextStyle(fontWeight: FontWeight.w700),
                          ),
                          trailing: Text(
                            rupees(product.price(rate)),
                            style: const TextStyle(
                              color: _gold,
                              fontSize: 16,
                              fontWeight: FontWeight.w800,
                            ),
                          ),
                          onTap: () {
                            HapticFeedback.selectionClick();
                            Navigator.pop(context, rate);
                          },
                        ),
                      ),
                  ],
                ),
              ),
            ),
          );
    if (!mounted || (!custom && rate == null)) return;
    final price = rate == null ? await customPrice() : product.price(rate);
    if (!mounted || price == null || available(product) <= 0) return;
    HapticFeedback.lightImpact();
    setState(() {
      final index = lines.indexWhere(
        (line) =>
            line.product == product &&
            line.rate == rate &&
            line.unitPrice == price,
      );
      if (index < 0) {
        lines.add(SaleLine(product, rate, price, 1));
      } else {
        lines[index] = SaleLine(
          product,
          rate,
          price,
          lines[index].quantity + 1,
        );
      }
    });
  }

  Future<int?> customPrice() {
    int? price;
    return showDialog<int>(
      context: context,
      builder: (context) => StatefulBuilder(
        builder: (context, setDialogState) => AlertDialog(
          title: const Text('Custom selling price'),
          content: TextField(
            autofocus: true,
            keyboardType: const TextInputType.numberWithOptions(decimal: true),
            decoration: const InputDecoration(
              labelText: 'Price per item (₹)',
              helperText: 'Enter a price greater than zero.',
            ),
            onChanged: (value) =>
                setDialogState(() => price = parseRupees(value)),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(context),
              child: const Text('Cancel'),
            ),
            FilledButton(
              onPressed: (price ?? 0) > 0
                  ? () => Navigator.pop(context, price)
                  : null,
              child: const Text('Add item'),
            ),
          ],
        ),
      ),
    );
  }

  void _addCoverFromLocator(String model, String rackId) {
    final targetName = '$model Cover ($rackId)'.toLowerCase();
    Product? match;
    for (final p in widget.store.catalog) {
      if (p.name.toLowerCase() == targetName && available(p) > 0) {
        match = p;
        break;
      }
    }
    setState(() {
      if (match != null) {
        lines.add(SaleLine(match, Rate.noWarranty, match.price(Rate.noWarranty), 1));
      } else {
        lines.add(
          SaleLine.custom(
            '$model Cover ($rackId)',
            null,
            12000,
            1,
            null,
          ),
        );
      }
      tab = 0;
    });
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(content: Text('Added $model ($rackId) to active bill.')),
    );
  }

  void _addGlassFromLocator(
    String model,
    String boxLabel, {
    int pricePaise = 10000,
  }) {
    final isUv = boxLabel.startsWith('UV Curved Shelf');
    setState(() {
      lines.add(
        SaleLine.custom(
          isUv
              ? '$model UV Curved Glass ($boxLabel)'
              : '$model Tempered Glass ($boxLabel)',
          Rate.noWarranty,
          pricePaise,
          1,
          null,
        ),
      );
      tab = 0;
    });
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(
          'Added $model ${isUv ? 'UV Curved Glass' : 'Glass'} ($boxLabel) to active bill.',
        ),
      ),
    );
  }

  Future<void> addCustomItem() async {
    final result =
        await showDialog<
          ({SaleLine line, String customer, String phone, bool register})
        >(
          context: context,
          builder: (context) => CustomItemForm(
            customer: customer,
            phone: phone,
            availability: {
              for (final product in widget.store.catalog)
                product: available(product),
            },
          ),
        );
    if (!mounted || result == null) return;
    setState(() {
      lines.add(result.line);
      customer = result.customer;
      phone = result.phone;
    });
    if (result.register) await review();
  }

  Future<void> review() async {
    final receipt = await Navigator.of(context).push<DemoReceipt>(
      MaterialPageRoute(
        builder: (_) => Checkout(
          lines: List.of(lines),
          number: widget.store.billNumber + 1,
          customer: customer,
          phone: phone,
          liveApi: widget.store.liveApi,
        ),
      ),
    );
    if (!mounted || receipt == null) return;
    setState(() {
      widget.store.billNumber++;
      if (widget.store.liveApi == null) {
        widget.store.bills.add(DemoBill(receipt, widget.account.name));
      }
      if (widget.store.liveApi == null && receipt.paid < receipt.total) {
        widget.store.dues.add(
          CustomerDue(
            customer: receipt.customer,
            phone: receipt.phone,
            item: 'Balance for bill #${receipt.number}',
            amount: receipt.total - receipt.paid,
          ),
        );
      }
      for (final line in lines) {
        final product = line.product;
        if (product != null) {
          sold.update(
            product.code,
            (qty) => qty + line.quantity,
            ifAbsent: () => line.quantity,
          );
        }
      }
      lines.clear();
      customer = phone = '';
    });
    unawaited(refreshLive());
    await Navigator.of(context)
        .push(MaterialPageRoute<void>(builder: (_) => receipt));
  }

  bool refreshing = false;
  Future<void> refreshLive() async {
    final api = widget.store.liveApi;
    if (api == null || refreshing) return;
    refreshing = true;
    try {
      final fresh = await api.loadStore(admin: widget.isAdmin);
      if (!mounted) return;
      final store = widget.store;
      setState(() {
        store.storeName = fresh.storeName;
        store.currency = fresh.currency;
        store.noWarrantyMultiplier = fresh.noWarrantyMultiplier;
        store.warrantyMultiplier = fresh.warrantyMultiplier;
        store.catalog
          ..clear()
          ..addAll(fresh.catalog);
        store.dues
          ..clear()
          ..addAll(fresh.dues);
        store.bills
          ..clear()
          ..addAll(fresh.bills);
        store.staff
          ..clear()
          ..addAll(fresh.staff);
        store.sold.clear();
      });
    } on PosApiException {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text(
              'Live data could not refresh. Reopen the tab to try again.',
            ),
          ),
        );
      }
    } finally {
      refreshing = false;
    }
  }

  @override
  Widget build(BuildContext context) {
    final visible = widget.store.catalog.where(
      (product) =>
          (query.trim().isNotEmpty ||
              category == 'All' ||
              product.category == category) &&
          (!inStockOnly || available(product) > 0) &&
          matchesProduct(product, query),
    ).toList()
      ..sort((a, b) {
        final aIn = available(a) > 0 ? 0 : 1;
        final bIn = available(b) > 0 ? 0 : 1;
        return aIn.compareTo(bIn);
      });
    final total = lines.fold(0, (sum, line) => sum + line.amount);
    final units = lines.fold(0, (sum, line) => sum + line.quantity);
    return Scaffold(
      appBar: AppBar(
        toolbarHeight: 82,
        automaticallyImplyLeading: false,
        actions: [
          Padding(
            padding: const EdgeInsets.symmetric(vertical: 14),
            child: Chip(
              visualDensity: VisualDensity.compact,
              side: BorderSide.none,
              backgroundColor: widget.isAdmin ? _gold : _panel,
              label: Text(
                widget.isAdmin ? 'Admin' : 'Executive',
                style: TextStyle(
                  color: widget.isAdmin ? Colors.black : Colors.white,
                ),
              ),
            ),
          ),
          IconButton(
            tooltip: 'Logout',
            onPressed: widget.onLogout ?? () => Navigator.pop(context),
            icon: const Icon(Icons.logout),
          ),
          const SizedBox(width: 4),
        ],
        title: Row(
          children: [
            const _MobitechMark(size: 36),
            const SizedBox(width: 8),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    [
                      'Billing Counter',
                      'Customer Dues',
                      'Business Summary',
                      'Stock',
                      'Sales Logs',
                      'Settings',
                      'Cover Locator',
                      'Tempered Glass',
                    ][tab],
                    style: const TextStyle(
                      fontSize: 22,
                      fontWeight: FontWeight.w800,
                    ),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                  ),
                  SizedBox(
                    height: 44,
                    child: showSignIn
                        ? _SessionNotice(
                            message: 'Signed in as ${widget.account.name}.',
                            success: true,
                            compact: true,
                            onDismiss: dismissSignInNotice,
                          )
                        : Align(
                            alignment: Alignment.centerLeft,
                            child: Text(
                              widget.store.storeName,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(
                                fontSize: 13,
                                color: _muted,
                              ),
                            ),
                          ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
      body: tab == 7
          ? TemperedGlassPage(
              canSell: widget.store.canSell,
              onAddGlassToBill: _addGlassFromLocator,
            )
          : tab == 6
          ? CoverLocatorPage(
              key: ValueKey('covers-$coverLocateQuery'),
              canSell: widget.store.canSell,
              initialQuery: coverLocateQuery,
              onAddCoverToBill: _addCoverFromLocator,
            )
          : tab == 1
          ? DuePage(
              store: widget.store,
              isAdmin: widget.isAdmin,
              staffName: widget.account.name,
              onChanged: refreshLive,
            )
          : tab > 1
          ? AdminPage(
              key: ValueKey(tab),
              tab: tab,
              store: widget.store,
              currentUser: widget.account.username,
              reserved: count,
              onSettingsChanged: () => setState(() {}),
              onDataChanged: refreshLive,
              availableUpdate: availableUpdate,
              onCheckForUpdate: () => _checkForAppUpdate(interactive: true),
            )
          : Column(
              children: [
                Expanded(
                  child: ListView(
                    keyboardDismissBehavior:
                        ScrollViewKeyboardDismissBehavior.onDrag,
                    padding: const EdgeInsets.fromLTRB(16, 12, 16, 12),
                    children: [
                      if (visible.isEmpty)
                        const Padding(
                          padding: EdgeInsets.symmetric(vertical: 28),
                          child: Center(
                            child: Text(
                              'No matching products. Try a different name or SKU.',
                              textAlign: TextAlign.center,
                              style: TextStyle(color: _muted),
                            ),
                          ),
                        ),
                      for (final product in visible)
                        Builder(
                          builder: (context) {
                            final avail = available(product);
                            final rack = _rackCodeOf(product);
                            final noWar = product.price(Rate.noWarranty);
                            final war = product.price(Rate.warranty);
                            final canAdd = widget.store.canSell && avail > 0;
                            return Opacity(
                              opacity: avail > 0 ? 1.0 : 0.55,
                              child: Container(
                                margin: const EdgeInsets.only(bottom: 7),
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 12,
                                  vertical: 9,
                                ),
                                decoration: BoxDecoration(
                                  color: _panel,
                                  borderRadius: BorderRadius.circular(6),
                                  border: Border.all(
                                    color: count(product) > 0 ? _gold : _border,
                                  ),
                                ),
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Row(
                                      children: [
                                        Expanded(
                                          child: Text(
                                            '${product.code} · $avail avail',
                                            maxLines: 1,
                                            overflow: TextOverflow.ellipsis,
                                            style: TextStyle(
                                              color: avail == 0
                                                  ? const Color(0xffffa9a4)
                                                  : _muted,
                                              fontSize: 11,
                                              fontWeight: FontWeight.w600,
                                            ),
                                          ),
                                        ),
                                        if (count(product) > 0) ...[
                                          _statusBadge(
                                            '${count(product)} in bill',
                                            _gold,
                                          ),
                                          const SizedBox(width: 6),
                                        ],
                                        if (rack != null) ...[
                                          Container(
                                            padding: const EdgeInsets.symmetric(
                                              horizontal: 6,
                                              vertical: 2,
                                            ),
                                            decoration: BoxDecoration(
                                              color: _gold,
                                              borderRadius:
                                                  BorderRadius.circular(4),
                                            ),
                                            child: Text(
                                              rack,
                                              style: const TextStyle(
                                                color: Colors.black,
                                                fontSize: 10,
                                                fontWeight: FontWeight.w800,
                                              ),
                                            ),
                                          ),
                                          const SizedBox(width: 4),
                                          InkWell(
                                            onTap: () {
                                              HapticFeedback.selectionClick();
                                              setState(() {
                                                coverLocateQuery = rack;
                                                tab = 6;
                                              });
                                            },
                                            borderRadius:
                                                BorderRadius.circular(4),
                                            child: Container(
                                              padding: const EdgeInsets.all(4),
                                              decoration: BoxDecoration(
                                                border: Border.all(
                                                  color: _border,
                                                ),
                                                borderRadius:
                                                    BorderRadius.circular(4),
                                              ),
                                              child: const Icon(
                                                Icons.my_location,
                                                size: 14,
                                                color: _gold,
                                              ),
                                            ),
                                          ),
                                        ],
                                      ],
                                    ),
                                    const SizedBox(height: 3),
                                    Text(
                                      _cleanProductTitle(product),
                                      maxLines: 2,
                                      overflow: TextOverflow.ellipsis,
                                      style: const TextStyle(
                                        fontSize: 14,
                                        fontWeight: FontWeight.w800,
                                        height: 1.2,
                                      ),
                                    ),
                                    if (widget.isAdmin && showBuyPrice) ...[
                                      const SizedBox(height: 3),
                                      Text(
                                        'Buy: ${rupees(product.buy)}',
                                        style: const TextStyle(
                                          color: _gold,
                                          fontSize: 12,
                                          fontWeight: FontWeight.w700,
                                        ),
                                      ),
                                    ],
                                    const SizedBox(height: 6),
                                    Wrap(
                                      spacing: 6,
                                      runSpacing: 6,
                                      crossAxisAlignment:
                                          WrapCrossAlignment.center,
                                      children: [
                                        if (!widget.store.canSell) ...[
                                          _statusBadge(rupees(noWar), _muted),
                                          _statusBadge(
                                            '${rupees(war)} (W)',
                                            _gold,
                                          ),
                                        ] else ...[
                                          FilledButton(
                                            style: FilledButton.styleFrom(
                                              minimumSize: const Size(0, 34),
                                              padding:
                                                  const EdgeInsets.symmetric(
                                                    horizontal: 10,
                                                    vertical: 4,
                                                  ),
                                            ),
                                            onPressed: canAdd
                                                ? () => quickAdd(
                                                    product,
                                                    Rate.noWarranty,
                                                  )
                                                : null,
                                            child: Text(
                                              '+ ${rupees(noWar)}',
                                              style: const TextStyle(
                                                fontSize: 12,
                                              ),
                                            ),
                                          ),
                                          if (war != noWar)
                                            OutlinedButton(
                                              style: OutlinedButton.styleFrom(
                                                minimumSize: const Size(0, 34),
                                                side: const BorderSide(
                                                  color: _gold,
                                                ),
                                                padding:
                                                    const EdgeInsets.symmetric(
                                                      horizontal: 9,
                                                      vertical: 4,
                                                    ),
                                              ),
                                              onPressed: canAdd
                                                  ? () => quickAdd(
                                                      product,
                                                      Rate.warranty,
                                                    )
                                                  : null,
                                              child: Text(
                                                '+ ${rupees(war)} (W)',
                                                style: const TextStyle(
                                                  fontSize: 12,
                                                  color: _gold,
                                                  fontWeight: FontWeight.w700,
                                                ),
                                              ),
                                            ),
                                          IconButton(
                                            tooltip: 'Custom price',
                                            padding: EdgeInsets.zero,
                                            constraints: const BoxConstraints(
                                              minWidth: 32,
                                              minHeight: 34,
                                            ),
                                            onPressed: canAdd
                                                ? () => choosePrice(
                                                    product,
                                                    custom: true,
                                                  )
                                                : null,
                                            icon: const Icon(
                                              Icons.tune,
                                              size: 16,
                                              color: _muted,
                                            ),
                                          ),
                                        ],
                                      ],
                                    ),
                                  ],
                                ),
                              ),
                            );
                          },
                        ),
                    ],
                  ),
                ),
                // Thumb-zone dock: category chips + search + custom item
                Container(
                  decoration: const BoxDecoration(
                    color: Color(0xff141417),
                    border: Border(top: BorderSide(color: _border)),
                  ),
                  padding: const EdgeInsets.fromLTRB(16, 10, 16, 10),
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      SingleChildScrollView(
                        scrollDirection: Axis.horizontal,
                        child: Row(
                          children: [
                            if (widget.isAdmin)
                              Padding(
                                padding: const EdgeInsets.only(right: 8),
                                child: FilterChip(
                                  avatar: Icon(
                                    showBuyPrice
                                        ? Icons.visibility_outlined
                                        : Icons.visibility_off_outlined,
                                    size: 16,
                                    color: showBuyPrice ? Colors.black : _gold,
                                  ),
                                  label: const Text('Buy ₹'),
                                  tooltip: showBuyPrice
                                      ? 'Hide buying prices'
                                      : 'Show buying prices',
                                  selected: showBuyPrice,
                                  showCheckmark: false,
                                  selectedColor: _gold,
                                  labelStyle: TextStyle(
                                    fontWeight: FontWeight.w700,
                                    color: showBuyPrice ? Colors.black : _gold,
                                  ),
                                  backgroundColor: _panel,
                                  side: BorderSide(
                                    color: showBuyPrice ? _gold : _border,
                                  ),
                                  onSelected: (v) {
                                    HapticFeedback.selectionClick();
                                    setState(() => showBuyPrice = v);
                                  },
                                ),
                              ),
                            Padding(
                              padding: const EdgeInsets.only(right: 8),
                              child: FilterChip(
                                label: const Text('In Stock'),
                                selected: inStockOnly,
                                showCheckmark: false,
                                selectedColor: _gold,
                                labelStyle: TextStyle(
                                  fontWeight: FontWeight.w700,
                                  color: inStockOnly ? Colors.black : _muted,
                                ),
                                backgroundColor: _panel,
                                onSelected: (v) {
                                  HapticFeedback.selectionClick();
                                  setState(() => inStockOnly = v);
                                },
                              ),
                            ),
                            for (final label in {
                              'All',
                              ...widget.store.catalog.map(
                                (product) => product.category,
                              ),
                            })
                              Padding(
                                padding: const EdgeInsets.only(right: 8),
                                child: ChoiceChip(
                                  materialTapTargetSize:
                                      MaterialTapTargetSize.padded,
                                  label: Text(label),
                                  labelStyle: TextStyle(
                                    fontWeight: FontWeight.w700,
                                    color: label == category
                                        ? Colors.black
                                        : _muted,
                                  ),
                                  showCheckmark: false,
                                  selectedColor: _gold,
                                  backgroundColor: _panel,
                                  selected: label == category,
                                  onSelected: (_) {
                                    HapticFeedback.selectionClick();
                                    setState(() => category = label);
                                  },
                                ),
                              ),
                          ],
                        ),
                      ),
                      const SizedBox(height: 8),
                      Row(
                        children: [
                          Expanded(
                            child: TextField(
                              controller: searchController,
                              focusNode: searchFocus,
                              onChanged: (value) =>
                                  setState(() => query = value),
                              decoration: InputDecoration(
                                labelText: 'Search products or codes',
                                prefixIcon: const Icon(Icons.search),
                                suffixIcon: query.isEmpty
                                    ? null
                                    : IconButton(
                                        tooltip: 'Clear product search',
                                        icon: const Icon(Icons.close, size: 19),
                                        onPressed: () {
                                          searchController.clear();
                                          setState(() => query = '');
                                          searchFocus.requestFocus();
                                        },
                                      ),
                              ),
                            ),
                          ),
                          const SizedBox(width: 10),
                          OutlinedButton.icon(
                            style: OutlinedButton.styleFrom(
                              minimumSize: const Size(48, 52),
                              side: const BorderSide(color: _gold),
                              shape: RoundedRectangleBorder(
                                borderRadius: BorderRadius.circular(6),
                              ),
                              padding: const EdgeInsets.symmetric(
                                horizontal: 14,
                              ),
                            ),
                            onPressed: widget.store.canSell
                                ? addCustomItem
                                : null,
                            icon: const Icon(Icons.add, size: 20),
                            label: const Text('Custom'),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
              ],
            ),
      bottomNavigationBar: DecoratedBox(
        decoration: const BoxDecoration(
          color: _panel,
          border: Border(top: BorderSide(color: _border)),
        ),
        child: SafeArea(
          minimum: const EdgeInsets.fromLTRB(16, 12, 16, 12),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              if (availableUpdate != null && !updateDismissed) ...[
                InkWell(
                  onTap: () => _showUpdateSheet(availableUpdate!),
                  borderRadius: BorderRadius.circular(10),
                  child: Container(
                    margin: const EdgeInsets.only(bottom: 8),
                    padding: const EdgeInsets.symmetric(
                      horizontal: 12,
                      vertical: 10,
                    ),
                    decoration: BoxDecoration(
                      color: const Color(0xff231e0d),
                      borderRadius: BorderRadius.circular(10),
                      border: Border.all(color: _gold),
                    ),
                    child: Row(
                      children: [
                        const Icon(
                          Icons.system_update,
                          color: _gold,
                          size: 18,
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: Text(
                            'New update ${availableUpdate!.version} ready · Tap to get APK',
                            style: const TextStyle(
                              color: _gold,
                              fontSize: 12,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                        ),
                        const Icon(
                          Icons.chevron_right,
                          color: _gold,
                          size: 18,
                        ),
                      ],
                    ),
                  ),
                ),
              ],
              if (!widget.store.canSell && tab == 0)
                const Padding(
                  padding: EdgeInsets.only(bottom: 6),
                  child: Text(
                    'Live data · View only. Use the website to make changes.',
                    style: TextStyle(color: _muted, fontWeight: FontWeight.w600),
                  ),
                ),
              if (tab == 0 && lines.isNotEmpty)
                Container(
                  margin: const EdgeInsets.only(bottom: 6),
                  padding: const EdgeInsets.symmetric(
                    horizontal: 12,
                    vertical: 6,
                  ),
                  decoration: BoxDecoration(
                    color: _panel,
                    border: Border.all(color: _gold),
                    borderRadius: BorderRadius.circular(6),
                  ),
                  child: Row(
                    children: [
                      Expanded(
                        child: Text(
                          '$units ${units == 1 ? 'item' : 'items'} • ${rupees(total)}',
                          style: const TextStyle(
                            color: _gold,
                            fontWeight: FontWeight.w800,
                            fontSize: 14,
                          ),
                        ),
                      ),
                      FilledButton(
                        style: FilledButton.styleFrom(
                          minimumSize: const Size(0, 36),
                          padding: const EdgeInsets.symmetric(horizontal: 14),
                        ),
                        onPressed: review,
                        child: const Text('View Bill →'),
                      ),
                    ],
                  ),
                ),
              const SizedBox(height: 4),
              Row(
                children: [
                  for (final (index, label, icon) in [
                    (0, 'Billing', Icons.point_of_sale),
                    (6, 'Covers', Icons.qr_code_scanner),
                    (7, 'Glass', Icons.shield_outlined),
                    if (widget.isAdmin)
                      (3, 'Stock', Icons.inventory_2_outlined)
                    else
                      (1, 'Due', Icons.account_balance_wallet_outlined),
                  ])
                    Expanded(
                      child: Padding(
                        padding: const EdgeInsets.symmetric(horizontal: 2),
                        child: Semantics(
                          selected: tab == index,
                          button: true,
                          child: Material(
                            key: ValueKey('nav-$label'),
                            color: tab == index ? _gold : Colors.transparent,
                            borderRadius: BorderRadius.circular(6),
                            clipBehavior: Clip.antiAlias,
                            child: InkWell(
                              onTap: () {
                                if (tab == index) return;
                                HapticFeedback.selectionClick();
                                setState(() => tab = index);
                                unawaited(refreshLive());
                              },
                              child: SizedBox(
                                height: 52,
                                child: Column(
                                  mainAxisAlignment: MainAxisAlignment.center,
                                  children: [
                                    Icon(
                                      icon,
                                      size: 18,
                                      color: tab == index
                                          ? Colors.black
                                          : _muted,
                                    ),
                                    const SizedBox(height: 2),
                                    Text(
                                      label,
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: TextStyle(
                                        fontSize: 11,
                                        fontWeight: tab == index
                                            ? FontWeight.w800
                                            : FontWeight.w600,
                                        color: tab == index
                                            ? Colors.black
                                            : _muted,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ),
                          ),
                        ),
                      ),
                    ),
                  if (widget.isAdmin)
                    Expanded(
                      child: Padding(
                        padding: const EdgeInsets.symmetric(horizontal: 2),
                        child: Material(
                          key: const ValueKey('nav-More'),
                          color: const [1, 2, 4, 5].contains(tab)
                              ? _gold
                              : Colors.transparent,
                          borderRadius: BorderRadius.circular(6),
                          clipBehavior: Clip.antiAlias,
                          child: InkWell(
                            onTap: _openMoreSheet,
                            child: SizedBox(
                              height: 52,
                              child: Column(
                                mainAxisAlignment: MainAxisAlignment.center,
                                children: [
                                  Icon(
                                    Icons.menu,
                                    size: 18,
                                    color: const [1, 2, 4, 5].contains(tab)
                                        ? Colors.black
                                        : _muted,
                                  ),
                                  const SizedBox(height: 2),
                                  Text(
                                    'More',
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: TextStyle(
                                      fontSize: 11,
                                      fontWeight: FontWeight.w700,
                                      color: const [1, 2, 4, 5].contains(tab)
                                          ? Colors.black
                                          : _muted,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ),
                        ),
                      ),
                    ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class DemoStore {
  DemoStore({this.readOnly = false, this.liveApi});
  final bool readOnly;
  final LiveCatalogApi? liveApi;
  bool get canSell =>
      !readOnly ||
      (liveApi != null && const bool.fromEnvironment('POS_ENABLE_SALES'));
  int billNumber = 1000;
  String storeName = 'Jamal Mobitech';
  String currency = '₹';
  double noWarrantyMultiplier = 2, warrantyMultiplier = 3;
  late final catalog = readOnly ? <Product>[] : [...products];
  final sold = <String, int>{};
  final dues = <CustomerDue>[];
  final bills = <DemoBill>[];
  late final staff = readOnly
      ? <DemoStaff>[]
      : [
          DemoStaff('admin', 'Admin', true, 'demo1234'),
          DemoStaff('executive', 'Executive', false, 'demo1234'),
        ];
  final expenses = <DateTime, List<DemoExpense>>{};
}

class CustomerDue {
  CustomerDue({
    required this.customer,
    required this.phone,
    required this.item,
    required this.amount,
    this.notes = '',
    DateTime? date,
    this.paidOnServer = false,
    this.serverId,
    this.linkedToBill = false,
  }) : date = date ?? DateTime.now();

  final String customer, phone, item, notes;
  final int amount;
  final DateTime date;
  bool paidOnServer;
  final int? serverId;
  final bool linkedToBill;
  bool get isPaid => paidOnServer || settlementBill != null;
  int? settlementBill;
}

class DuePage extends StatefulWidget {
  const DuePage({
    super.key,
    required this.store,
    required this.isAdmin,
    required this.staffName,
    required this.onChanged,
  });
  final DemoStore store;
  final bool isAdmin;
  final String staffName;
  final Future<void> Function() onChanged;

  @override
  State<DuePage> createState() => _DuePageState();
}

class _DuePageState extends State<DuePage> {
  bool settling = false;
  Future<void> createDue() async {
    final due = await showDialog<CustomerDue>(
      context: context,
      builder: (_) => NewDueForm(catalog: widget.store.catalog),
    );
    if (!mounted || due == null) return;
    final api = widget.store.liveApi;
    if (api == null) {
      setState(() => widget.store.dues.insert(0, due));
      return;
    }
    await changeLive(
      () => api.write('/api/dues', {
        'type': 'customer_due',
        'customerName': due.customer,
        'customerPhone': due.phone,
        'itemName': due.item,
        'sellPrice': due.amount / 100,
        'notes': due.notes,
      }, create: true),
    );
  }

  Future<void> changeLive(Future<void> Function() action) async {
    if (settling) return;
    setState(() => settling = true);
    try {
      await action();
    } on PosApiException catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text(error.message)));
      }
    } finally {
      await widget.onChanged();
      if (mounted) setState(() => settling = false);
    }
  }

  Future<void> confirmPaid(CustomerDue due) async {
    if (settling || due.isPaid) return;
    HapticFeedback.selectionClick();
    final method = await showModalBottomSheet<String>(
      context: context,
      showDragHandle: true,
      backgroundColor: _panel,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (context) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(
                'Confirm ${rupees(due.amount)} received',
                style: const TextStyle(
                  fontSize: 17,
                  fontWeight: FontWeight.w800,
                ),
              ),
              const SizedBox(height: 10),
              for (final method in ['Cash', 'UPI', 'Card'])
                Padding(
                  padding: const EdgeInsets.only(bottom: 8),
                  child: ListTile(
                    minTileHeight: 54,
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(6),
                      side: const BorderSide(color: _border),
                    ),
                    tileColor: _background,
                    title: Text(
                      method,
                      style: const TextStyle(fontWeight: FontWeight.w700),
                    ),
                    trailing: const Icon(Icons.chevron_right, color: _gold),
                    onTap: () {
                      HapticFeedback.selectionClick();
                      Navigator.pop(context, method);
                    },
                  ),
                ),
              TextButton(
                style: TextButton.styleFrom(minimumSize: const Size(48, 48)),
                onPressed: () => Navigator.pop(context),
                child: const Text('Cancel'),
              ),
            ],
          ),
        ),
      ),
    );
    if (!mounted || method == null || due.isPaid) return;
    final api = widget.store.liveApi;
    int? number;
    if (api != null) {
      final id = due.serverId;
      if (id == null) return;
      setState(() => settling = true);
      try {
        number = await api.settleDue(id, method);
        if (!mounted) return;
        setState(() => due.paidOnServer = true);
        unawaited(widget.onChanged());
        if (number == null) {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(content: Text('This due was already paid.')),
          );
          return;
        }
      } on PosApiException {
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(
              content: Text(
                'Could not verify payment. Check the due status before collecting again.',
              ),
            ),
          );
        }
        return;
      } finally {
        if (mounted) setState(() => settling = false);
      }
    } else {
      number = ++widget.store.billNumber;
    }
    final receipt = DemoReceipt(
      number: number,
      lines: [SaleLine.custom(due.item, null, due.amount, 1, null)],
      customer: due.customer,
      phone: due.phone,
      payment: method,
      paid: due.amount,
      recordedTotal: api == null ? null : due.amount,
    );
    setState(() {
      due.settlementBill = number;
      if (api == null) {
        widget.store.bills.add(
          DemoBill(receipt, widget.staffName, settlement: true),
        );
      }
    });
    await Navigator.of(context)
        .push(MaterialPageRoute<void>(builder: (_) => receipt));
  }

  Future<void> deleteDue(CustomerDue due) async {
    if (!widget.isAdmin || due.linkedToBill || settling) return;
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Delete due entry?'),
        content: Text('${due.item} · ${rupees(due.amount)}'),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(context, true),
            child: const Text('Delete due'),
          ),
        ],
      ),
    );
    if (mounted && confirmed == true) {
      final api = widget.store.liveApi;
      if (api == null) {
        setState(() => widget.store.dues.remove(due));
      } else if (due.serverId != null) {
        await changeLive(() => api.deleteDue(due.serverId!));
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final dues = widget.store.dues;
    final pending = dues.where((due) => !due.isPaid);
    final total = pending.fold(0, (sum, due) => sum + due.amount);
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Card(
          child: Padding(
            padding: const EdgeInsets.all(20),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'Pending Customer Dues (${pending.length})',
                  style: const TextStyle(color: _muted),
                ),
                Text(
                  rupees(total),
                  style: const TextStyle(
                    color: _gold,
                    fontSize: 30,
                    fontWeight: FontWeight.w800,
                  ),
                ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 16),
        if (widget.isAdmin && widget.store.canSell)
          ExpensePanel(store: widget.store),
        Text(
          'Customer Due Register',
          style: Theme.of(context).textTheme.titleLarge,
        ),
        const SizedBox(height: 8),
        if (widget.store.canSell)
          FilledButton.icon(
            onPressed: settling ? null : createDue,
            icon: const Icon(Icons.add),
            label: const Text('New Customer Due'),
          ),
        const SizedBox(height: 12),
        if (dues.isEmpty)
          const Center(
            child: Padding(
              padding: EdgeInsets.all(20),
              child: Text('No customer dues yet.'),
            ),
          ),
        for (final due in dues)
          Card(
            child: Padding(
              padding: const EdgeInsets.all(14),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Text(
                    due.customer.isEmpty ? 'Walk-in customer' : due.customer,
                    style: const TextStyle(
                      fontSize: 17,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    MaterialLocalizations.of(context)
                        .formatMediumDate(due.date),
                    style: const TextStyle(color: _muted),
                  ),
                  Text(due.item),
                  if (due.notes.isNotEmpty)
                    Text(due.notes, style: const TextStyle(color: _muted)),
                  const SizedBox(height: 6),
                  Wrap(
                    alignment: WrapAlignment.spaceBetween,
                    crossAxisAlignment: WrapCrossAlignment.center,
                    spacing: 10,
                    runSpacing: 6,
                    children: [
                      Text(
                        rupees(due.amount),
                        style: const TextStyle(
                          fontSize: 20,
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                      _statusBadge(
                        due.settlementBill != null
                            ? 'Paid · Bill #${due.settlementBill}'
                            : due.isPaid
                            ? 'Paid'
                            : 'Pending',
                        !due.isPaid
                            ? const Color(0xffffa9a4)
                            : const Color(0xff9ae5b7),
                      ),
                    ],
                  ),
                  Wrap(
                    spacing: 8,
                    children: [
                      if ((!widget.store.readOnly || due.serverId != null) &&
                          !due.isPaid)
                        OutlinedButton(
                          onPressed: settling ? null : () => confirmPaid(due),
                          style: OutlinedButton.styleFrom(
                            minimumSize: const Size(48, 48),
                          ),
                          child: const Text('Confirm Paid'),
                        ),
                      if (widget.isAdmin &&
                          widget.store.canSell &&
                          !due.linkedToBill)
                        TextButton(
                          onPressed: settling ? null : () => deleteDue(due),
                          style: TextButton.styleFrom(
                            minimumSize: const Size(48, 48),
                          ),
                          child: const Text('Delete'),
                        ),
                    ],
                  ),
                ],
              ),
            ),
          ),
      ],
    );
  }
}

class NewDueForm extends StatefulWidget {
  const NewDueForm({super.key, required this.catalog});
  final List<Product> catalog;

  @override
  State<NewDueForm> createState() => _NewDueFormState();
}

class _NewDueFormState extends State<NewDueForm> {
  final form = GlobalKey<FormState>();
  final itemController = TextEditingController();
  String customer = '', phone = '', item = '', amount = '', notes = '';
  bool chosen = false;

  @override
  void dispose() {
    itemController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AlertDialog(
    scrollable: true,
    title: const Text('New Customer Due'),
    content: Form(
      key: form,
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          for (final (label, type, limit, update, validate)
              in <
                (
                  String,
                  TextInputType,
                  int,
                  ValueChanged<String>,
                  FormFieldValidator<String>?,
                )
              >[
                (
                  'Customer name',
                  TextInputType.name,
                  100,
                  (value) => customer = value,
                  (value) =>
                      customer.trim().isEmpty ? 'Enter a customer name.' : null,
                ),
                (
                  'Phone (optional)',
                  TextInputType.phone,
                  25,
                  (value) => phone = value,
                  null,
                ),
                (
                  'Product / item',
                  TextInputType.text,
                  120,
                  (value) => setState(() {
                    item = value;
                    chosen = false;
                  }),
                  (value) => item.trim().isEmpty
                      ? 'Enter a product or service.'
                      : null,
                ),
                (
                  'Due amount (₹)',
                  const TextInputType.numberWithOptions(decimal: true),
                  11,
                  (value) => amount = value,
                  (value) => (parseRupees(amount) ?? 0) <= 0
                      ? 'Enter an amount above zero.'
                      : null,
                ),
                (
                  'Notes (optional)',
                  TextInputType.text,
                  300,
                  (value) => notes = value,
                  null,
                ),
              ]) ...[
            TextFormField(
              controller: label == 'Product / item' ? itemController : null,
              decoration: InputDecoration(labelText: label),
              keyboardType: type,
              maxLength: limit,
              onChanged: update,
              validator: validate,
            ),
            if (label == 'Product / item' && !chosen)
              ProductSuggestions(
                catalog: widget.catalog,
                query: item,
                onSelect: (product) {
                  itemController.text = product.name;
                  setState(() {
                    item = product.name;
                    chosen = true;
                  });
                },
              ),
          ],
        ],
      ),
    ),
    actions: [
      TextButton(
        onPressed: () => Navigator.pop(context),
        child: const Text('Cancel'),
      ),
      FilledButton(
        onPressed: () {
          if (form.currentState?.validate() != true) return;
          Navigator.pop(
            context,
            CustomerDue(
              customer: customer.trim(),
              phone: phone.trim(),
              item: item.trim(),
              amount: parseRupees(amount)!,
              notes: notes.trim(),
            ),
          );
        },
        child: const Text('Save due'),
      ),
    ],
  );
}

class CustomItemForm extends StatefulWidget {
  const CustomItemForm({
    super.key,
    required this.customer,
    required this.phone,
    required this.availability,
  });
  final String customer, phone;
  final Map<Product, int> availability;

  @override
  State<CustomItemForm> createState() => _CustomItemFormState();
}

class _CustomItemFormState extends State<CustomItemForm> {
  final form = GlobalKey<FormState>();
  final itemController = TextEditingController();
  String name = '', buy = '', sell = '', qty = '1';
  late String customer = widget.customer, phone = widget.phone;
  Rate rate = Rate.noWarranty;
  Product? selectedProduct;

  @override
  void dispose() {
    itemController.dispose();
    super.dispose();
  }

  Product? get linkedProduct {
    final query = name.trim().toLowerCase();
    return selectedProduct ??
        widget.availability.keys
            .where(
              (product) =>
                  product.name.toLowerCase() == query ||
                  product.code.toLowerCase() == query,
            )
            .firstOrNull;
  }

  void submit({required bool register}) {
    if (form.currentState?.validate() != true) return;
    final linked = linkedProduct;
    final price = parseRupees(sell)!;
    final quantity = int.parse(qty);
    Navigator.pop(context, (
      line: linked == null
          ? SaleLine.custom(
              name.trim(),
              rate,
              price,
              quantity,
              parseRupees(buy),
            )
          : SaleLine(linked, rate, price, quantity),
      customer: customer.trim(),
      phone: phone.trim(),
      register: register,
    ));
  }

  @override
  Widget build(BuildContext context) {
    final linked = linkedProduct;
    return AlertDialog(
      scrollable: true,
      title: const Text('Add Custom Item to Bill'),
      content: Form(
        key: form,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const Text(
              'Bill a service or link an inventory item to sell at an agreed price.',
            ),
            const SizedBox(height: 16),
            TextFormField(
              controller: itemController,
              decoration: const InputDecoration(
                labelText: 'Item / Service Name',
                hintText: 'Search by product name or SKU',
              ),
              maxLength: 120,
              onChanged: (value) => setState(() {
                name = value;
                selectedProduct = null;
              }),
              validator: (value) =>
                  name.trim().isEmpty ? 'Enter an item or service name.' : null,
            ),
            if (linked == null)
              ProductSuggestions(
                catalog: widget.availability.keys,
                query: name,
                onSelect: (product) {
                  itemController.text = product.name;
                  setState(() {
                    name = product.name;
                    selectedProduct = product;
                  });
                },
              ),
            const SizedBox(height: 8),
            if (linked != null)
              Text(
                'Linked to ${linked.code} · ${widget.availability[linked]} available',
              )
            else
              TextFormField(
                initialValue: buy,
                keyboardType: const TextInputType.numberWithOptions(
                  decimal: true,
                ),
                decoration: const InputDecoration(
                  labelText: 'Buy Price (₹, optional)',
                ),
                onChanged: (value) => buy = value,
                validator: (value) =>
                    buy.trim().isNotEmpty && parseRupees(buy) == null
                    ? 'Enter a valid price or leave it blank.'
                    : null,
              ),
            const SizedBox(height: 8),
            TextFormField(
              keyboardType: const TextInputType.numberWithOptions(
                decimal: true,
              ),
              decoration: const InputDecoration(labelText: 'Sell Price (₹)'),
              onChanged: (value) => sell = value,
              validator: (value) => (parseRupees(sell) ?? 0) <= 0
                  ? 'Enter a selling price above zero.'
                  : null,
            ),
            const SizedBox(height: 8),
            TextFormField(
              initialValue: qty,
              keyboardType: TextInputType.number,
              decoration: const InputDecoration(labelText: 'Qty'),
              onChanged: (value) => qty = value.trim(),
              validator: (value) {
                final quantity = int.tryParse(qty);
                if (quantity == null || quantity < 1 || quantity > 500) {
                  return 'Enter a whole quantity from 1 to 500.';
                }
                final stock = widget.availability[linked];
                return stock != null && quantity > stock
                    ? 'Only $stock available.'
                    : null;
              },
            ),
            const SizedBox(height: 8),
            Wrap(
              spacing: 8,
              children: [
                for (final option in [Rate.noWarranty, Rate.warranty])
                  ChoiceChip(
                    label: Text(
                      option == Rate.warranty ? 'With Warranty' : 'No Warranty',
                    ),
                    selected: rate == option,
                    onSelected: (_) => setState(() => rate = option),
                  ),
              ],
            ),
            const SizedBox(height: 8),
            TextFormField(
              initialValue: customer,
              maxLength: 100,
              decoration: const InputDecoration(
                labelText: 'Customer Name (Optional)',
              ),
              onChanged: (value) => customer = value,
            ),
            TextFormField(
              initialValue: phone,
              maxLength: 25,
              keyboardType: TextInputType.phone,
              decoration: const InputDecoration(labelText: 'Phone (Optional)'),
              onChanged: (value) => phone = value,
            ),
          ],
        ),
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(context),
          child: const Text('Cancel'),
        ),
        OutlinedButton(
          onPressed: () => submit(register: false),
          child: const Text('Add to Cart'),
        ),
        FilledButton(
          onPressed: () => submit(register: true),
          child: const Text('Register Bill Now'),
        ),
      ],
    );
  }
}

class Checkout extends StatefulWidget {
  const Checkout({
    super.key,
    required this.lines,
    required this.number,
    required this.customer,
    required this.phone,
    this.liveApi,
  });
  final List<SaleLine> lines;
  final int number;
  final String customer, phone;
  final LiveCatalogApi? liveApi;

  @override
  State<Checkout> createState() => _CheckoutState();
}

class _CheckoutState extends State<Checkout> {
  late String name = widget.customer, phone = widget.phone;
  String payment = 'Cash';
  String received = '';
  String paymentAmount = 'Pay in full';
  bool submitting = false;
  String? submitError;
  Future<DemoReceipt> Function()? retry;

  Future<void> submit(int total, int paid) async {
    if (submitting) return;
    final api = widget.liveApi;
    if (api == null) {
      Navigator.pop(
        context,
        DemoReceipt(
          number: widget.number,
          lines: widget.lines,
          customer: name.trim(),
          phone: phone.trim(),
          payment: payment,
          paid: paid,
        ),
      );
      return;
    }
    if (retry == null) {
      final id = _checkoutId();
      final customer = name.trim(), contact = phone.trim(), method = payment;
      retry = () => api.registerBill(
        widget.lines,
        requestId: id,
        customer: customer,
        phone: contact,
        payment: method,
        paid: paid,
        total: total,
      );
    }
    setState(() {
      submitting = true;
      submitError = null;
    });
    try {
      final receipt = await retry!();
      if (mounted) Navigator.pop(context, receipt);
    } on PosApiException catch (failure) {
      if (!mounted) return;
      setState(() {
        if (failure.definitive) retry = null;
        submitError = failure.definitive ? failure.message : 'Could not verify the result. Retry this same bill before starting another.';
      });
    } finally {
      if (mounted) setState(() => submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final total = widget.lines.fold(0, (sum, line) => sum + line.amount);
    final partial = paymentAmount != 'Pay in full';
    final paid = switch (paymentAmount) {
      'Pay half' => (total + 1) ~/ 2,
      'Partial payment' => parseRupees(received),
      _ => total,
    };
    final valid = paid != null && (!partial || (paid > 0 && paid < total));
    return PopScope(
      canPop: !submitting && retry == null,
      child: Scaffold(
        appBar: AppBar(title: const Text('Review bill')),
        body: SafeArea(
          child: ListView(
            padding: const EdgeInsets.all(16),
            children: [
              AbsorbPointer(
                absorbing: retry != null,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Text(
                      'Amount to collect',
                      style: Theme.of(context).textTheme.titleMedium,
                    ),
                    Text(
                      rupees(total),
                      style: const TextStyle(
                        color: _gold,
                        fontSize: 28,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                    const SizedBox(height: 6),
                    Wrap(
                      spacing: 8,
                      runSpacing: 4,
                      children: [
                        for (final option in [
                          'Pay in full',
                          'Pay half',
                          'Partial payment',
                        ])
                          ChoiceChip(
                            label: Text(option),
                            selected: paymentAmount == option,
                            onSelected: total > 1 || option == 'Pay in full'
                                ? (_) => setState(() => paymentAmount = option)
                                : null,
                          ),
                      ],
                    ),
                    if (paymentAmount == 'Partial payment')
                      TextFormField(
                        initialValue: received,
                        keyboardType: const TextInputType.numberWithOptions(
                          decimal: true,
                        ),
                        decoration: InputDecoration(
                          labelText: 'Amount received (₹)',
                          errorText: received.isNotEmpty && !valid
                              ? 'Enter an amount below ${rupees(total)} and above ₹0.'
                              : null,
                        ),
                        onChanged: (value) => setState(() => received = value),
                      ),
                    if (partial && valid)
                      ListTile(
                        title: Text('Received · ${rupees(paid)}'),
                        subtitle: Text('Balance due · ${rupees(total - paid)}'),
                      ),
                    const Divider(),
                    Text(
                      'Bill items',
                      style: Theme.of(context).textTheme.titleMedium,
                    ),
                    for (final line in widget.lines)
                      ListTile(
                        title: Text(line.name),
                        subtitle: Text(
                          '${line.quantity} × ${rupees(line.unitPrice)} · ${line.rate?.label ?? 'Custom price'}',
                        ),
                        trailing: Text(rupees(line.amount)),
                      ),
                    const SizedBox(height: 16),
                    Text(
                      'Customer details',
                      style: Theme.of(context).textTheme.titleMedium,
                    ),
                    const SizedBox(height: 8),
                    TextFormField(
                      initialValue: name,
                      onChanged: (value) => name = value,
                      decoration: const InputDecoration(
                        labelText: 'Customer name (optional)',
                        counterText: '',
                      ),
                      maxLength: 100,
                    ),
                    const SizedBox(height: 8),
                    TextFormField(
                      initialValue: phone,
                      onChanged: (value) => phone = value,
                      keyboardType: TextInputType.phone,
                      decoration: const InputDecoration(
                        labelText: 'Phone number (optional)',
                        counterText: '',
                      ),
                      maxLength: 25,
                    ),
                    const SizedBox(height: 12),
                    Text(
                      'Payment method',
                      style: Theme.of(context).textTheme.titleMedium,
                    ),
                    const SizedBox(height: 8),
                    Wrap(
                      spacing: 10,
                      runSpacing: 8,
                      children: [
                        for (final method in ['Cash', 'UPI', 'Card'])
                          ChoiceChip(
                            materialTapTargetSize:
                                MaterialTapTargetSize.padded,
                            label: Text(method),
                            labelStyle: TextStyle(
                              fontWeight: FontWeight.w700,
                              color: payment == method ? Colors.black : _muted,
                            ),
                            showCheckmark: false,
                            selectedColor: _gold,
                            backgroundColor: _panel,
                            selected: payment == method,
                            onSelected: (_) {
                              HapticFeedback.selectionClick();
                              setState(() => payment = method);
                            },
                          ),
                      ],
                    ),
                  ],
                ),
              ),
              if (submitError != null)
                Padding(
                  padding: const EdgeInsets.only(top: 12),
                  child: Text(
                    submitError!,
                    style: TextStyle(
                      color: Theme.of(context).colorScheme.error,
                    ),
                  ),
                ),
            ],
          ),
        ),
        bottomNavigationBar: DecoratedBox(
          decoration: const BoxDecoration(
            color: _panel,
            border: Border(top: BorderSide(color: _border)),
          ),
          child: SafeArea(
            minimum: const EdgeInsets.fromLTRB(16, 10, 16, 14),
            child: FilledButton(
              style: FilledButton.styleFrom(
                minimumSize: const Size.fromHeight(52),
              ),
              onPressed: valid && !submitting
                  ? () {
                      HapticFeedback.mediumImpact();
                      submit(total, paid);
                    }
                  : null,
              child: Text(
                submitting
                    ? 'Registering…'
                    : retry != null
                    ? 'Check and retry bill'
                    : 'Register ${widget.liveApi == null ? 'demo ' : ''}bill · ${rupees(total)}',
              ),
            ),
          ),
        ),
      ),
    );
  }
}

String _checkoutId() {
  final random = Random.secure();
  final bytes = List<int>.generate(16, (_) => random.nextInt(256));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  final hex = bytes
      .map((byte) => byte.toRadixString(16).padLeft(2, '0'))
      .join();
  return '${hex.substring(0, 8)}-${hex.substring(8, 12)}-${hex.substring(12, 16)}-${hex.substring(16, 20)}-${hex.substring(20)}';
}

class DemoReceipt extends StatelessWidget {
  const DemoReceipt({
    super.key,
    required this.number,
    required this.lines,
    required this.customer,
    required this.phone,
    required this.payment,
    required this.paid,
    this.recordedTotal,
    this.voided = false,
    this.serverId,
  });
  final int number, paid;
  final List<SaleLine> lines;
  final String customer, phone, payment;
  final int? recordedTotal;
  final bool voided;
  final int? serverId;
  int get total =>
      recordedTotal ?? lines.fold(0, (sum, line) => sum + line.amount);

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Receipt')),
    body: SafeArea(
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Card(
            color: Colors.white,
            child: DefaultTextStyle(
              style: const TextStyle(color: Colors.black, fontSize: 15),
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text(
                      'JAMAL MOBITECH',
                      style: TextStyle(
                        fontWeight: FontWeight.bold,
                        fontSize: 20,
                      ),
                    ),
                    Text(
                      '${recordedTotal == null ? 'Demo bill' : 'Bill'} #$number · $payment',
                    ),
                    if (voided)
                      const Text(
                        'Voided',
                        style: TextStyle(color: Color(0xff9c2323)),
                      ),
                    if (customer.isNotEmpty) Text(customer),
                    if (phone.isNotEmpty) Text(phone),
                    const Divider(),
                    for (final line in lines)
                      Padding(
                        padding: const EdgeInsets.symmetric(vertical: 6),
                        child: Row(
                          children: [
                            Expanded(
                              child: Text(
                                '${line.name}\n${line.quantity} × ${rupees(line.unitPrice)}',
                              ),
                            ),
                            Text(rupees(line.amount)),
                          ],
                        ),
                      ),
                    const Divider(),
                    if (!voided && paid < total)
                      Text('Bill total · ${rupees(total)}'),
                    if (!voided)
                      Text(
                        'Total paid · ${rupees(paid)}',
                        style: const TextStyle(fontWeight: FontWeight.bold),
                      ),
                    if (!voided && paid < total)
                      Text('Balance due · ${rupees(total - paid)}'),
                  ],
                ),
              ),
            ),
          ),
          const SizedBox(height: 12),
          FilledButton(
            onPressed: () => Navigator.pop(context),
            child: const Text('Done'),
          ),
        ],
      ),
    ),
  );
}
