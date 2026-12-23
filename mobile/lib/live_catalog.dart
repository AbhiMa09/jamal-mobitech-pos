part of 'main.dart';

class PosApiException implements Exception {
  const PosApiException(this.message, {this.definitive = false});
  final String message;
  final bool definitive;
}

class LiveCatalogApi {
  LiveCatalogApi(this.client, this.origin);
  final http.Client client;
  final Uri origin;
  String? _username;
  Map<String, dynamic>? _settings;
  String? _nativeCookie;

  Future<Map<String, dynamic>> _request(
    String path, {
    Map<String, Object?>? body,
    bool post = false,
    bool patch = false,
    bool delete = false,
  }) async {
    final uri = origin.resolve(path);
    try {
      final headers = {
        'Content-Type': 'application/json',
        if (!kIsWeb && _nativeCookie != null) 'Cookie': _nativeCookie!,
      };
      final request =
          http.Request(
              post
                  ? 'POST'
                  : patch
                  ? 'PATCH'
                  : delete
                  ? 'DELETE'
                  : 'GET',
              uri,
            )
            ..headers.addAll(headers)
            ..followRedirects = false;
      if (body != null) request.body = jsonEncode(body);
      final response = await client
          .send(request)
          .then(http.Response.fromStream)
          .timeout(const Duration(seconds: 15));
      if (response.statusCode == 401) {
        throw PosApiException(
          path == '/api/auth/login'
              ? 'Invalid username or password, or this account is disabled.'
              : 'Your session expired. Sign out and sign in again.',
          definitive: true,
        );
      }
      if (response.statusCode < 200 || response.statusCode >= 300) {
        if (response.statusCode >= 400 && response.statusCode < 500) {
          final error = jsonDecode(utf8.decode(response.bodyBytes));
          if (error is Map && error['error'] is String) {
            throw PosApiException(error['error'] as String, definitive: true);
          }
        }
        throw const PosApiException(
          'The POS server could not complete the request.',
        );
      }
      if (!kIsWeb && path == '/api/auth/login') {
        _nativeCookie = RegExp(r'jm_pos_session=[^;,]+')
            .firstMatch(response.headers['set-cookie'] ?? '')
            ?.group(0);
        if (_nativeCookie != null) {
          try {
            final prefs = await SharedPreferences.getInstance();
            await prefs.setString('jm_pos_cookie', _nativeCookie!);
          } catch (_) {}
        }
      }
      return jsonDecode(utf8.decode(response.bodyBytes))
          as Map<String, dynamic>;
    } on TimeoutException {
      throw const PosApiException(
        'The POS server took too long to respond. Try again.',
      );
    } on http.ClientException {
      throw const PosApiException('Could not reach the POS server.');
    } on FormatException {
      throw const PosApiException(
        'The POS server returned an invalid response.',
      );
    } on TypeError {
      throw const PosApiException(
        'The POS server returned an invalid response.',
      );
    }
  }

  Future<({String name, String role})> signIn(
    String username,
    String password,
  ) async {
    final response = await _request(
      '/api/auth/login',
      post: true,
      body: {'username': username, 'password': password},
    );
    final user = response['user'];
    if (user is! Map ||
        user['displayName'] is! String ||
        !['admin', 'executive'].contains(user['role'])) {
      throw const PosApiException(
        'The POS server returned an invalid staff account.',
      );
    }
    _username = user['username'] is String
        ? user['username'] as String
        : username;
    _settings = response['settings'] as Map<String, dynamic>?;
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString('jm_pos_last_username', _username!);
    } catch (_) {}
    return (name: user['displayName'] as String, role: user['role'] as String);
  }

  Future<({String name, String role})?> restoreSession() async {
    SharedPreferences? prefs;
    try {
      prefs = await SharedPreferences.getInstance();
    } catch (_) {
      return null;
    }
    if (!kIsWeb) {
      final saved = prefs.getString('jm_pos_cookie');
      if (saved == null || saved.isEmpty) return null;
      _nativeCookie = saved;
    }
    try {
      final response = await _request('/api/auth/me');
      final user = response['user'];
      if (user is! Map ||
          user['displayName'] is! String ||
          !['admin', 'executive'].contains(user['role'])) {
        if (!kIsWeb) {
          await prefs.remove('jm_pos_cookie');
          _nativeCookie = null;
        }
        return null;
      }
      _username = user['username'] is String ? user['username'] as String : '';
      _settings = response['settings'] as Map<String, dynamic>?;
      if (_username!.isNotEmpty) {
        await prefs.setString('jm_pos_last_username', _username!);
      }
      return (name: user['displayName'] as String, role: user['role'] as String);
    } on PosApiException {
      if (!kIsWeb) {
        await prefs.remove('jm_pos_cookie');
        _nativeCookie = null;
      }
      return null;
    }
  }

  Future<List<Product>> products() async {
    final response = await _request('/api/products');
    try {
      return [
        for (final product in response['products'] as List<dynamic>)
          Product(
            product['code'] as String,
            product['name'] as String,
            product['category'] as String,
            product['stock'] as int,
            product['buyPrice'] is num ? _paise(product['buyPrice']) : 0,
            serverId: product['id'] as int?,
            customNoWarrantyPrice: product['customNoWarrantyPrice'] is num
                ? _paise(product['customNoWarrantyPrice'])
                : null,
            customWarrantyPrice: product['customWarrantyPrice'] is num
                ? _paise(product['customWarrantyPrice'])
                : null,
            noWarrantyPrice: ((product['noWarrantyPrice'] as num) * 100)
                .round(),
            warrantyPrice: ((product['warrantyPrice'] as num) * 100).round(),
          ),
      ];
    } on TypeError {
      throw const PosApiException(
        'The POS server returned an invalid catalog.',
      );
    }
  }

  Future<void> signOut() async {
    try {
      await _request('/api/auth/logout', post: true);
    } finally {
      _nativeCookie = null;
      try {
        final prefs = await SharedPreferences.getInstance();
        await prefs.remove('jm_pos_cookie');
      } catch (_) {}
    }
  }

  void close() => client.close();

  String get username => _username ?? '';

  Future<void> write(
    String path,
    Map<String, Object?> body, {
    bool create = false,
  }) async {
    final response = await _request(
      path,
      body: body,
      post: create,
      patch: !create,
    );
    if (path == '/api/settings' &&
        response['settings'] is Map<String, dynamic>) {
      _settings = response['settings'] as Map<String, dynamic>;
    }
  }

  Future<void> deleteDue(int id) async {
    await _request('/api/dues?type=customer_due&id=$id', delete: true);
  }

  Future<void> deleteBill(int id) async {
    await _request('/api/bills/$id', delete: true);
  }

  Future<Map<String, dynamic>> restocks() async =>
      await _request('/api/restocks');

  Future<void> addRestockMemo(Map<String, Object?> body) async {
    await _request('/api/restocks', body: body, post: true);
  }

  Future<void> deleteRestockMemo(int id) async {
    await _request('/api/restocks/$id', delete: true);
  }

  Future<List<DemoExpense>> expenses(DateTime month) async {
    final key = '${month.year}-${month.month.toString().padLeft(2, '0')}';
    final data = await _request('/api/dues?month=$key');
    try {
      return [
        for (final raw in data['expenses'] as List)
          DemoExpense(raw['label'] as String, serverId: raw['id'] as int)
            ..amount = _paise(raw['amount'])
            ..paid = raw['status'] == 'paid',
      ];
    } on TypeError {
      throw const PosApiException('The POS server returned invalid expenses.');
    }
  }

  Future<DemoReceipt> registerBill(
    List<SaleLine> lines, {
    required String requestId,
    required String customer,
    required String phone,
    required String payment,
    required int paid,
    required int total,
  }) async {
    final items = <Object>[];
    for (final line in lines) {
      final product = line.product;
      if (product != null && product.serverId == null) {
        throw const PosApiException(
          'This product has no server reference. Reload the catalog.',
          definitive: true,
        );
      }
      items.add({
        if (product == null) ...{
          'customName': line.name,
          'unitBuy': line.buyPrice == null ? null : line.buyPrice! / 100,
          'unitSell': line.unitPrice / 100,
        } else ...{
          'productId': product.serverId,
          if (line.rate == Rate.cost)
            'costPrice': true
          else if (line.rate == null ||
              line.unitPrice != product.price(line.rate!))
            'unitSell': line.unitPrice / 100,
        },
        'quantity': line.quantity,
        'warranty': line.rate == Rate.warranty,
      });
    }
    final response = await _request(
      '/api/bills',
      post: true,
      body: {
        'clientRequestId': requestId,
        'items': items,
        'customerName': customer,
        'customerPhone': phone,
        'paymentMethod': payment.toLowerCase(),
        'amountReceived': paid / 100,
        'expectedTotal': total / 100,
      },
    );
    final bill = response['bill'];
    if (bill is! Map ||
        bill['billNo'] is! int ||
        bill['amountReceived'] is! num ||
        bill['totalSale'] is! num) {
      throw const PosApiException(
        'Could not verify the bill. Retry this checkout to check its status.',
      );
    }
    return DemoReceipt(
      number: bill['billNo'] as int,
      lines: lines,
      customer: customer,
      phone: phone,
      payment: payment,
      paid: _paise(bill['amountReceived']),
      recordedTotal: _paise(bill['totalSale']),
    );
  }

  Future<int?> settleDue(int id, String method) async {
    final response = await _request(
      '/api/dues',
      patch: true,
      body: {
        'type': 'customer_due',
        'id': id,
        'status': 'paid',
        'paymentMethod': method.toLowerCase(),
      },
    );
    final billNo = response['billNo'];
    if (response['ok'] != true || (billNo != null && billNo is! int)) {
      throw const PosApiException(
        'Could not verify the settlement. Refresh before trying again.',
      );
    }
    return billNo as int?;
  }

  Future<DemoStore> loadStore({required bool admin}) async {
    final catalog = products();
    final dues = _request('/api/dues?includeExpenses=false');
    final bills = admin
        ? _request('/api/bills?range=all')
        : Future.value(<String, dynamic>{'bills': []});
    final staff = admin
        ? _request('/api/users')
        : Future.value(<String, dynamic>{'users': []});
    try {
      final results = await Future.wait<Object>([catalog, dues, bills, staff]);
      final store = DemoStore(readOnly: true, liveApi: this)
        ..catalog.addAll(results[0] as List<Product>);
      final settings = _settings;
      if (settings != null) {
        store.storeName = settings['storeName'] as String;
        store.currency = settings['currencySymbol'] as String;
        store.noWarrantyMultiplier = (settings['noWarMultiplier'] as num)
            .toDouble();
        store.warrantyMultiplier = (settings['warMultiplier'] as num)
            .toDouble();
      }
      for (final raw in (results[1] as Map)['customerDues'] as List) {
        store.dues.add(
          CustomerDue(
            serverId: raw['id'] as int?,
            linkedToBill: raw['sourceBillId'] != null,
            customer: raw['customerName'] as String,
            phone: raw['customerPhone'] as String? ?? '',
            item: raw['itemName'] as String,
            amount: _paise(raw['sellPrice']),
            date: DateTime.parse(raw['dueDate'] as String).toLocal(),
            notes: raw['notes'] as String? ?? '',
            paidOnServer: raw['status'] == 'paid',
          ),
        );
      }
      for (final raw in ((results[2] as Map)['bills'] as List).reversed) {
        final total = _paise(raw['totalSale']);
        store.bills.add(
          DemoBill(
            DemoReceipt(
              serverId: raw['id'] as int,
              number: raw['billNo'] as int,
              lines: [
                for (final item in raw['items'] as List)
                  SaleLine.custom(
                    item['name'] as String,
                    item['warranty'] == true ? Rate.warranty : Rate.noWarranty,
                    _paise(item['unitSell']),
                    item['quantity'] as int,
                    item['unitBuy'] is num ? _paise(item['unitBuy']) : null,
                  ),
              ],
              customer: raw['customerName'] as String? ?? '',
              phone: raw['customerPhone'] as String? ?? '',
              payment: (raw['paymentMethod'] as String).toUpperCase(),
              paid: raw['amountReceived'] is num
                  ? _paise(raw['amountReceived'])
                  : total,
              recordedTotal: total,
              voided: raw['status'] == 'voided',
            ),
            raw['staffName'] as String,
            date: DateTime.parse(raw['createdAt'] as String).toLocal(),
            recordedProfit: raw['costPending'] == true
                ? 0
                : _paise(raw['totalProfit']),
          ),
        );
      }
      for (final raw in (results[3] as Map)['users'] as List) {
        store.staff.add(
          DemoStaff(
            raw['username'] as String,
            raw['displayName'] as String,
            raw['role'] == 'admin',
            '',
            serverId: raw['id'] as int?,
          )..active = raw['isActive'] as bool,
        );
      }
      return store;
    } on TypeError {
      throw const PosApiException(
        'The POS server returned invalid workspace data.',
      );
    } on FormatException {
      throw const PosApiException(
        'The POS server returned invalid workspace data.',
      );
    }
  }

  int _paise(dynamic value) => ((value as num) * 100).round();
}

class LiveCatalogPage extends StatefulWidget {
  const LiveCatalogPage({super.key, required this.api, required this.user});
  final LiveCatalogApi api;
  final ({String name, String role}) user;
  @override
  State<LiveCatalogPage> createState() => _LiveCatalogPageState();
}

class _LiveCatalogPageState extends State<LiveCatalogPage> {
  late Future<DemoStore> store = widget.api.loadStore(
    admin: widget.user.role == 'admin',
  );
  bool signingOut = false;

  Future<void> signOut() async {
    if (signingOut) return;
    setState(() => signingOut = true);
    try {
      await widget.api.signOut();
      if (mounted) Navigator.pop(context);
    } on PosApiException catch (failure) {
      if (!mounted) return;
      setState(() => signingOut = false);
      ScaffoldMessenger.of(context)
          .showSnackBar(SnackBar(content: Text(failure.message)));
    }
  }

  @override
  Widget build(BuildContext context) => PopScope(
    canPop: false,
    child: FutureBuilder<DemoStore>(
      future: store,
      builder: (context, snapshot) {
        if (snapshot.hasData) {
          return Register(
            store: snapshot.data!,
            account: DemoStaff(
              widget.api.username,
              widget.user.name,
              widget.user.role == 'admin',
              '',
            ),
            onLogout: signOut,
          );
        }
        final error = snapshot.error;
        return Scaffold(
          appBar: AppBar(
            automaticallyImplyLeading: false,
            title: const _Brand(),
            actions: [
              IconButton(
                tooltip: 'Logout',
                onPressed: signingOut ? null : signOut,
                icon: const Icon(Icons.logout),
              ),
            ],
          ),
          body: Center(
            child: error == null
                ? const CircularProgressIndicator()
                : Padding(
                    padding: const EdgeInsets.all(24),
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Text(
                          error is PosApiException
                              ? error.message
                              : 'Could not load the POS workspace.',
                        ),
                        const SizedBox(height: 12),
                        OutlinedButton(
                          onPressed: () => setState(
                            () => store = widget.api.loadStore(
                              admin: widget.user.role == 'admin',
                            ),
                          ),
                          child: const Text('Retry'),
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
