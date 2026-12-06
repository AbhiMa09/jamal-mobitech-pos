part of 'main.dart';

class DemoBill {
  DemoBill(
    this.receipt,
    this.staff, {
    this.settlement = false,
    DateTime? date,
    this.recordedProfit,
  }) : date = date ?? DateTime.now();
  final DemoReceipt receipt;
  final String staff;
  final bool settlement;
  final DateTime date;
  final int? recordedProfit;
  Iterable<SaleLine> get saleLines =>
      settlement || receipt.voided ? const [] : receipt.lines;
  int get profit =>
      recordedProfit ??
      saleLines
          .where((line) => line.buyPrice != null)
          .fold(
            0,
            (sum, line) => sum + line.amount - line.buyPrice! * line.quantity,
          );
}

class DemoStaff {
  DemoStaff(
    this.username,
    this.name,
    this.isAdmin,
    this.password, {
    this.serverId,
  });
  final String username, name, password;
  final bool isAdmin;
  final int? serverId;
  bool active = true;
}

class DemoExpense {
  DemoExpense(this.name, {this.serverId});
  final String name;
  int amount = 0;
  bool paid = false;
  final int? serverId;
}

class AdminPage extends StatefulWidget {
  const AdminPage({
    super.key,
    required this.tab,
    required this.store,
    required this.reserved,
    required this.onSettingsChanged,
    required this.currentUser,
    required this.onDataChanged,
    this.availableUpdate,
    this.onCheckForUpdate,
  });
  final int tab;
  final DemoStore store;
  final int Function(Product) reserved;
  final VoidCallback onSettingsChanged;
  final String currentUser;
  final Future<void> Function() onDataChanged;
  final AppUpdateInfo? availableUpdate;
  final Future<void> Function()? onCheckForUpdate;

  @override
  State<AdminPage> createState() => _AdminPageState();
}

class _AdminPageState extends State<AdminPage> {
  DemoStore get store => widget.store;
  String filter = '', period = 'Today';
  bool saving = false;
  bool checkingUpdate = false;
  bool loadingRestocks = false;
  List<Map<String, dynamic>> restockMemos = const [];
  Map<String, dynamic> restockSummary = const {};

  @override
  void initState() {
    super.initState();
    if (widget.tab == 3 && store.liveApi != null) {
      unawaited(_loadRestocks());
    }
  }

  Future<void> _loadRestocks() async {
    final api = store.liveApi;
    if (api == null || loadingRestocks) return;
    setState(() => loadingRestocks = true);
    try {
      final data = await api.restocks();
      if (!mounted) return;
      setState(() {
        restockMemos = [
          for (final m in (data['memos'] as List<dynamic>? ?? const []))
            if (m is Map<String, dynamic>) m,
        ];
        restockSummary =
            (data['summary'] as Map<String, dynamic>?) ?? const {};
      });
    } catch (_) {
      // Ignore transient restock fetch errors.
    } finally {
      if (mounted) setState(() => loadingRestocks = false);
    }
  }

  Future<bool> saveLive(Future<void> Function() action) async {
    if (saving) return false;
    setState(() => saving = true);
    try {
      await action();
      await widget.onDataChanged();
      return true;
    } on PosApiException catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text(error.message)));
      }
      return false;
    } finally {
      if (mounted) setState(() => saving = false);
    }
  }

  DateTime day = DateUtils.dateOnly(DateTime.now());

  int stock(Product product) => product.stock - (store.sold[product.code] ?? 0);
  String money(int amount) => rupees(amount).replaceFirst('₹', store.currency);

  Future<void> openBill(DemoBill bill) =>
      Navigator.of(context)
          .push(MaterialPageRoute<void>(builder: (_) => bill.receipt));

  Future<void> copyBills(Iterable<DemoBill> bills) async {
    String csv(String value) => '"${value.replaceAll('"', '""')}"';
    final text = [
      'Bill,Date,Staff,Payment,Total (INR),Received (INR),Balance (INR),Type',
      for (final bill in bills)
        [
          bill.receipt.number,
          bill.date.toIso8601String(),
          csv(bill.staff),
          csv(bill.receipt.payment),
          bill.receipt.total / 100,
          bill.receipt.paid / 100,
          (bill.receipt.total - bill.receipt.paid) / 100,
          bill.settlement ? 'Due settlement' : 'Sale',
        ].join(','),
    ].join('\n');
    try {
      await Clipboard.setData(ClipboardData(text: text));
      if (mounted) {
        ScaffoldMessenger.of(context)
            .showSnackBar(const SnackBar(content: Text('Bills CSV copied.')));
      }
    } catch (_) {
      if (!mounted) return;
      await showDialog<void>(
        context: context,
        builder: (context) => AlertDialog(
          scrollable: true,
          title: const Text('Bills CSV'),
          content: SelectableText(text),
        ),
      );
    }
  }

  Future<void> alterBill(DemoBill bill, String action) async {
    final api = store.liveApi;
    final id = bill.receipt.serverId;
    if (api == null || id == null || saving) return;
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: Text('$action bill #${bill.receipt.number}?'),
        content: const Text(
          'This may restore stock and change sales reports. Review the bill before confirming.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(context, true),
            child: Text(action),
          ),
        ],
      ),
    );
    if (!mounted || confirmed != true) return;
    await saveLive(
      () => action == 'Void'
          ? api.write('/api/bills/$id', {'status': 'voided'})
          : api.deleteBill(id),
    );
  }

  Widget billRow(DemoBill bill) {
    final info = MaterialLocalizations.of(context);
    return ListTile(
      title: Text(
        'Bill #${bill.receipt.number} · ${money(bill.receipt.total)}',
      ),
      subtitle: Text(
        '${info.formatCompactDate(bill.date)} · ${bill.staff} · ${bill.receipt.payment}'
        '${bill.receipt.voided
            ? ' · Voided'
            : bill.settlement
            ? ' · Due settlement'
            : ''}',
      ),
      trailing: store.canSell && bill.receipt.serverId != null
          ? PopupMenuButton<String>(
              tooltip: 'Bill actions',
              onSelected: (action) => alterBill(bill, action),
              itemBuilder: (_) => [
                if (!bill.receipt.voided)
                  const PopupMenuItem(value: 'Void', child: Text('Void bill')),
                const PopupMenuItem(
                  value: 'Delete permanently',
                  child: Text('Delete permanently'),
                ),
              ],
            )
          : const Icon(Icons.chevron_right),
      onTap: () => openBill(bill),
    );
  }

  List<Widget> stats() {
    final today = DateUtils.dateOnly(DateTime.now());
    final yesterday = DateTime(today.year, today.month, today.day - 1);
    final now = store.bills.reversed
        .where(
          (bill) => switch (period) {
            'Today' => DateUtils.isSameDay(bill.date, today),
            'Yesterday' => DateUtils.isSameDay(bill.date, yesterday),
            'Last 7 Days' => !bill.date.isBefore(
              DateTime(today.year, today.month, today.day - 6),
            ),
            'Last 30 Days' => !bill.date.isBefore(
              DateTime(today.year, today.month, today.day - 29),
            ),
            _ => true,
          },
        )
        .toList();
    final activeBills = now.where((bill) => !bill.receipt.voided);
    final sales = activeBills.where((bill) => !bill.settlement);
    final lines = sales.expand((bill) => bill.saleLines);
    final out = store.catalog.where((product) => stock(product) == 0);
    final received = <String, int>{};
    final itemRows = <(String, String), List<SaleLine>>{};
    for (final bill in activeBills) {
      received.update(
        bill.receipt.payment,
        (value) => value + bill.receipt.paid,
        ifAbsent: () => bill.receipt.paid,
      );
    }
    for (final line in lines) {
      final key = (line.product?.code ?? 'CUSTOM', line.name);
      itemRows.putIfAbsent(key, () => []).add(line);
    }
    int revenue(Iterable<SaleLine> rows) =>
        rows.fold(0, (sum, line) => sum + line.amount);
    int profit(Iterable<SaleLine> rows) => rows
        .where((line) => line.buyPrice != null)
        .fold(
          0,
          (sum, line) => sum + line.amount - line.buyPrice! * line.quantity,
        );
    int units(Iterable<SaleLine> rows) =>
        rows.fold(0, (sum, line) => sum + line.quantity);
    final dayBills = store.bills.reversed.where(
      (bill) => DateUtils.isSameDay(bill.date, day),
    );
    return [
      DropdownButtonFormField<String>(
        initialValue: period,
        decoration: const InputDecoration(labelText: 'Sales period'),
        items: [
          for (final value in [
            'Today',
            'Yesterday',
            'Last 7 Days',
            'Last 30 Days',
            'All Time',
          ])
            DropdownMenuItem(value: value, child: Text(value)),
        ],
        onChanged: (value) {
          if (value != null) setState(() => period = value);
        },
      ),
      const SizedBox(height: 10),
      OutlinedButton.icon(
        onPressed: () => copyBills(now),
        icon: const Icon(Icons.copy),
        label: const Text('Copy bills CSV'),
      ),
      _adminSection(context, 'Business Summary', [
        LayoutBuilder(
          builder: (context, constraints) {
            final width = (constraints.maxWidth - 8) / 2;
            return Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                SizedBox(
                  width: width,
                  child: _statCard(
                    'Total Sales Revenue',
                    money(
                      sales.fold(0, (sum, bill) => sum + bill.receipt.total),
                    ),
                    Icons.payments_outlined,
                    color: _gold,
                  ),
                ),
                SizedBox(
                  width: width,
                  child: _statCard(
                    store.readOnly ? 'Recorded Profit' : 'Known-cost Profit',
                    money(sales.fold(0, (sum, bill) => sum + bill.profit)),
                    Icons.trending_up,
                  ),
                ),
                SizedBox(
                  width: width,
                  child: _statCard(
                    'Bills Registered',
                    '${activeBills.length}',
                    Icons.receipt_long_outlined,
                  ),
                ),
                SizedBox(
                  width: width,
                  child: _statCard(
                    'Total Units Sold',
                    '${units(lines)}',
                    Icons.inventory_2_outlined,
                  ),
                ),
                SizedBox(
                  width: constraints.maxWidth,
                  child: _statCard(
                    'Out of Stock',
                    '${out.length}',
                    Icons.warning_amber,
                    color: const Color(0xffffa9a4),
                  ),
                ),
              ],
            );
          },
        ),
        if (lines.any((line) => line.buyPrice == null))
          const Text('Profit excludes items with an undisclosed buying price.'),
        for (final entry in received.entries)
          _adminMetric('${entry.key} received', money(entry.value)),
      ]),
      _adminSection(context, 'Daily Sales Calendar', [
        CalendarDatePicker(
          initialDate: day,
          firstDate: DateTime(today.year - 2),
          lastDate: today,
          onDateChanged: (date) => setState(() => day = date),
        ),
        Text(MaterialLocalizations.of(context).formatFullDate(day)),
        _adminMetric(
          'Sales',
          money(
            dayBills
                .where((bill) => !bill.receipt.voided && !bill.settlement)
                .fold(0, (sum, bill) => sum + bill.receipt.total),
          ),
        ),
        _adminMetric(
          store.readOnly ? 'Recorded Profit' : 'Known-cost profit',
          money(
            dayBills
                .where((bill) => !bill.receipt.voided && !bill.settlement)
                .fold(0, (sum, bill) => sum + bill.profit),
          ),
        ),
        if (dayBills.isEmpty) const Text('No bills on this date.'),
        for (final bill in dayBills) billRow(bill),
      ]),
      _adminSection(context, 'Restock Needed', [
        if (out.isEmpty) const Text('No zero-stock products.'),
        for (final product in out)
          _adminMetric('${product.name} · ${product.code}', '0 available'),
      ]),
      _adminSection(context, 'Items Sold Breakdown', [
        if (itemRows.isEmpty) const Text('No sales in this period.'),
        for (final entry in itemRows.entries)
          ListTile(
            contentPadding: EdgeInsets.zero,
            title: Text(entry.key.$2),
            subtitle: Text(
              '${entry.key.$1} · ${units(entry.value)} sold · Profit ${entry.value.any((line) => line.buyPrice == null) ? 'pending' : money(profit(entry.value))}',
            ),
            trailing: Text(money(revenue(entry.value))),
          ),
      ]),
    ];
  }

  Future<void> editProduct([Product? product]) async {
    final overrideNoWarranty = product?.serverId == null
        ? product?.noWarrantyPrice
        : product?.customNoWarrantyPrice;
    final overrideWarranty = product?.serverId == null
        ? product?.warrantyPrice
        : product?.customWarrantyPrice;
    final result = await _adminForm(
      context,
      product == null ? 'Add New Product' : 'Edit Product',
      {
        'Product name': product?.name ?? '',
        if (product == null) 'Short code': '',
        'Category': product?.category ?? '',
        'Buying price (₹)': product == null ? '' : _amountInput(product.buy),
        'Stock quantity': product == null ? '10' : '${stock(product)}',
        'No-warranty price override (optional)': overrideNoWarranty == null
            ? ''
            : _amountInput(overrideNoWarranty),
        'Warranty price override (optional)': overrideWarranty == null
            ? ''
            : _amountInput(overrideWarranty),
      },
      validate: (fields) {
        final code = product?.code ?? fields['Short code']!.toUpperCase();
        final quantity = int.tryParse(fields['Stock quantity']!);
        if (fields['Product name']!.isEmpty ||
            code.isEmpty ||
            fields['Category']!.isEmpty) {
          return 'Enter a product name, code, and category.';
        }
        if (product == null && store.catalog.any((item) => item.code == code)) {
          return 'That product code already exists.';
        }
        if (quantity == null ||
            quantity < (product == null ? 0 : widget.reserved(product))) {
          return 'Stock must cover the quantity on the current bill.';
        }
        if (fields['Buying price (₹)']!.isNotEmpty &&
            (parseRupees(fields['Buying price (₹)']!) ?? -1) < 0) {
          return 'Buying price cannot be negative.';
        }
        for (final label in [
          'No-warranty price override (optional)',
          'Warranty price override (optional)',
        ]) {
          if (fields[label]!.isNotEmpty &&
              (parseRupees(fields[label]!) ?? 0) <= 0) {
            return 'Enter a positive price override or leave it blank.';
          }
        }
        return null;
      },
    );
    if (!mounted || result == null) return;
    final code = product?.code ?? result['Short code']!.toUpperCase();
    final buy = parseRupees(result['Buying price (₹)']!) ?? 0;
    final api = store.liveApi;
    if (api != null) {
      if (product != null && product.serverId == null) return;
      final quantity = int.parse(result['Stock quantity']!);
      final noWar = parseRupees(
        result['No-warranty price override (optional)']!,
      );
      final war = parseRupees(result['Warranty price override (optional)']!);
      await saveLive(
        () => api.write(
          product == null
              ? '/api/products'
              : '/api/products/${product.serverId}',
          {
            'name': result['Product name'],
            'code': code,
            'category': result['Category'],
            'buyPrice': buy / 100,
            if (product == null || quantity != stock(product))
              'stock': quantity,
            if (product != null && quantity != stock(product))
              'expectedStock': product.stock,
            'customNoWarrantyPrice': noWar == null ? null : noWar / 100,
            'customWarrantyPrice': war == null ? null : war / 100,
          },
          create: product == null,
        ),
      );
      return;
    }
    final updated = Product(
      code,
      result['Product name']!,
      result['Category']!,
      int.parse(result['Stock quantity']!) + (store.sold[code] ?? 0),
      buy,
      noWarrantyPrice:
          parseRupees(result['No-warranty price override (optional)']!) ??
          (buy * store.noWarrantyMultiplier).round(),
      warrantyPrice:
          parseRupees(result['Warranty price override (optional)']!) ??
          (buy * store.warrantyMultiplier).round(),
    );
    setState(() {
      if (product == null) {
        store.catalog.insert(0, updated);
      } else {
        store.catalog[store.catalog.indexOf(product)] = updated;
      }
    });
  }

  Future<void> _openRestockDialog() async {
    final api = store.liveApi;
    if (api == null) return;
    final supplierCtrl = TextEditingController();
    final itemCtrl = TextEditingController();
    final qtyCtrl = TextEditingController(text: '1');
    final rateCtrl = TextEditingController();
    final catCtrl = TextEditingController(text: 'Accessories & Utility');
    final sellNoWarCtrl = TextEditingController();
    final sellWarCtrl = TextEditingController();
    final notesCtrl = TextEditingController();
    var mode = 'cash';
    var createNew = false;
    var applyStock = true;
    Product? selectedProd;
    final items = <Map<String, Object?>>[];
    try {
      await showDialog<void>(
        context: context,
        builder: (dialogContext) => StatefulBuilder(
          builder: (dialogContext, setDialogState) {
            final total = items.fold<double>(
              0,
              (s, it) =>
                  s + ((it['qty'] as int) * (it['unitRate'] as num).toDouble()),
            );
            final qText = itemCtrl.text.trim().toLowerCase();
            final suggestions = !createNew &&
                    selectedProd == null &&
                    qText.isNotEmpty
                ? store.catalog
                    .where(
                      (p) =>
                          p.name.toLowerCase().contains(qText) ||
                          p.code.toLowerCase().contains(qText),
                    )
                    .take(5)
                    .toList()
                : const <Product>[];

            return AlertDialog(
              scrollable: true,
              title: const Text('Log Restock Memo'),
              content: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  TextField(
                    controller: supplierCtrl,
                    decoration: const InputDecoration(
                      labelText: 'Supplier / Party Name',
                      hintText: 'e.g. Life Style',
                      isDense: true,
                    ),
                  ),
                  const SizedBox(height: 8),
                  Row(
                    children: [
                      for (final m in ['cash', 'upi', 'due'])
                        Expanded(
                          child: Padding(
                            padding: const EdgeInsets.symmetric(horizontal: 2),
                            child: ChoiceChip(
                              label: Text(m.toUpperCase()),
                              selected: mode == m,
                              onSelected: (_) =>
                                  setDialogState(() => mode = m),
                            ),
                          ),
                        ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  Row(
                    children: [
                      ChoiceChip(
                        label: const Text('Existing Item'),
                        selected: !createNew,
                        onSelected: (_) => setDialogState(() {
                          createNew = false;
                        }),
                      ),
                      const SizedBox(width: 8),
                      ChoiceChip(
                        label: const Text('+ New Item'),
                        selected: createNew,
                        onSelected: (_) => setDialogState(() {
                          createNew = true;
                          selectedProd = null;
                        }),
                      ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  TextField(
                    controller: itemCtrl,
                    onChanged: (_) => setDialogState(() {
                      selectedProd = null;
                    }),
                    decoration: InputDecoration(
                      labelText: createNew
                          ? 'New Product Name'
                          : 'Search Existing Item',
                      isDense: true,
                    ),
                  ),
                  if (suggestions.isNotEmpty)
                    Container(
                      margin: const EdgeInsets.only(top: 4),
                      decoration: BoxDecoration(
                        color: _background,
                        border: Border.all(color: _border),
                        borderRadius: BorderRadius.circular(6),
                      ),
                      child: Column(
                        children: [
                          for (final p in suggestions)
                            ListTile(
                              dense: true,
                              title: Text(
                                p.name,
                                style: const TextStyle(fontSize: 12),
                              ),
                              subtitle: Text(
                                '${p.code} · Stock ${p.stock} · Buy ₹${(p.buy / 100).toStringAsFixed(0)}',
                                style: const TextStyle(
                                  fontSize: 11,
                                  color: _muted,
                                ),
                              ),
                              onTap: () => setDialogState(() {
                                selectedProd = p;
                                itemCtrl.text = p.name;
                                if (p.buy > 0) {
                                  rateCtrl.text = (p.buy / 100)
                                      .toStringAsFixed(0);
                                }
                              }),
                            ),
                        ],
                      ),
                    ),
                  if (selectedProd != null)
                    Padding(
                      padding: const EdgeInsets.only(top: 4),
                      child: Text(
                        'Linked: ${selectedProd!.code} (Stock ${selectedProd!.stock})',
                        style: const TextStyle(
                          color: Color(0xff9ae5b7),
                          fontSize: 11,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ),
                  if (createNew) ...[
                    const SizedBox(height: 8),
                    TextField(
                      controller: catCtrl,
                      decoration: const InputDecoration(
                        labelText: 'Category',
                        isDense: true,
                      ),
                    ),
                  ],
                  const SizedBox(height: 8),
                  Row(
                    children: [
                      Expanded(
                        child: TextField(
                          controller: qtyCtrl,
                          keyboardType: TextInputType.number,
                          decoration: const InputDecoration(
                            labelText: 'Qty',
                            isDense: true,
                          ),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: TextField(
                          controller: rateCtrl,
                          keyboardType: const TextInputType.numberWithOptions(
                            decimal: true,
                          ),
                          decoration: const InputDecoration(
                            labelText: 'Buy ₹',
                            isDense: true,
                          ),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  Row(
                    children: [
                      Expanded(
                        child: TextField(
                          controller: sellNoWarCtrl,
                          keyboardType: const TextInputType.numberWithOptions(
                            decimal: true,
                          ),
                          decoration: const InputDecoration(
                            labelText: 'Sell No-War ₹',
                            isDense: true,
                          ),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: TextField(
                          controller: sellWarCtrl,
                          keyboardType: const TextInputType.numberWithOptions(
                            decimal: true,
                          ),
                          decoration: const InputDecoration(
                            labelText: 'Sell War ₹',
                            isDense: true,
                          ),
                        ),
                      ),
                      const SizedBox(width: 8),
                      FilledButton(
                        onPressed: () {
                          final name = itemCtrl.text.trim();
                          final q = int.tryParse(qtyCtrl.text.trim()) ?? 1;
                          final r = double.tryParse(rateCtrl.text.trim()) ?? 0;
                          final snw = double.tryParse(
                            sellNoWarCtrl.text.trim(),
                          );
                          final sw = double.tryParse(sellWarCtrl.text.trim());
                          if (name.isEmpty) return;
                          setDialogState(() {
                            items.add({
                              'productId': selectedProd?.serverId,
                              'itemName': name,
                              'qty': q < 1 ? 1 : q,
                              'unitRate': r < 0 ? 0 : r,
                              'createNew': createNew && selectedProd == null,
                              'category': catCtrl.text.trim().isEmpty
                                  ? 'Accessories & Utility'
                                  : catCtrl.text.trim(),
                              'sellNoWar': ?snw,
                              'sellWar': ?sw,
                            });
                            itemCtrl.clear();
                            qtyCtrl.text = '1';
                            rateCtrl.clear();
                            sellNoWarCtrl.clear();
                            sellWarCtrl.clear();
                            selectedProd = null;
                          });
                        },
                        child: const Text('Add'),
                      ),
                    ],
                  ),
                  if (items.isNotEmpty) ...[
                    const SizedBox(height: 10),
                    for (final it in items)
                      Padding(
                        padding: const EdgeInsets.symmetric(vertical: 2),
                        child: Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            Expanded(
                              child: Text(
                                '${it['itemName']} × ${it['qty']}${it['createNew'] == true ? ' (NEW)' : ''}',
                                style: const TextStyle(fontSize: 12),
                              ),
                            ),
                            Text(
                              '₹${((it['qty'] as int) * (it['unitRate'] as num).toDouble()).toStringAsFixed(0)}',
                              style: const TextStyle(
                                fontSize: 12,
                                fontWeight: FontWeight.w700,
                                color: _gold,
                              ),
                            ),
                          ],
                        ),
                      ),
                    const Divider(height: 14, color: _border),
                    Text(
                      'Total: ₹${total.toStringAsFixed(0)}',
                      textAlign: TextAlign.right,
                      style: const TextStyle(
                        fontWeight: FontWeight.w800,
                        color: _gold,
                      ),
                    ),
                  ],
                  const SizedBox(height: 8),
                  CheckboxListTile(
                    contentPadding: EdgeInsets.zero,
                    dense: true,
                    value: applyStock,
                    onChanged: (v) =>
                        setDialogState(() => applyStock = v ?? true),
                    title: const Text(
                      'Add Qty & prices to Inventory',
                      style: TextStyle(fontSize: 12),
                    ),
                  ),
                  TextField(
                    controller: notesCtrl,
                    decoration: const InputDecoration(
                      labelText: 'Notes (Optional)',
                      isDense: true,
                    ),
                  ),
                ],
              ),
              actions: [
                TextButton(
                  onPressed: () => Navigator.pop(dialogContext),
                  child: const Text('Cancel'),
                ),
                FilledButton(
                  onPressed: items.isEmpty || supplierCtrl.text.trim().isEmpty
                      ? null
                      : () async {
                          final now = DateTime.now();
                          final dateStr =
                              '${now.year}-${now.month.toString().padLeft(2, '0')}-${now.day.toString().padLeft(2, '0')}';
                          Navigator.pop(dialogContext);
                          await saveLive(
                            () => api.addRestockMemo({
                              'supplierName': supplierCtrl.text.trim(),
                              'memoDate': dateStr,
                              'paymentMethod': mode,
                              'notes': notesCtrl.text.trim().isEmpty
                                  ? null
                                  : notesCtrl.text.trim(),
                              'applyStock': applyStock,
                              'items': items,
                            }),
                          );
                          await _loadRestocks();
                        },
                  child: const Text('Save Memo'),
                ),
              ],
            );
          },
        ),
      );
    } finally {
      supplierCtrl.dispose();
      itemCtrl.dispose();
      qtyCtrl.dispose();
      rateCtrl.dispose();
      catCtrl.dispose();
      sellNoWarCtrl.dispose();
      sellWarCtrl.dispose();
      notesCtrl.dispose();
    }
  }

  List<Widget> inventory() {
    final matches = store.catalog.where(
      (product) =>
          matchesProduct(product, filter) ||
          product.category.toLowerCase().contains(filter.trim().toLowerCase()),
    );
    return [
      if (store.liveApi != null)
        _adminSection(context, 'Restock Spend & Memos', [
          _adminMetric(
            'This month restock',
            '₹${((restockSummary['monthSpend'] as num?) ?? 0).toStringAsFixed(0)}',
          ),
          _adminMetric(
            'All-time restock',
            '₹${((restockSummary['totalSpend'] as num?) ?? 0).toStringAsFixed(0)}',
          ),
          if (store.canSell) ...[
            const SizedBox(height: 6),
            OutlinedButton.icon(
              onPressed: saving ? null : _openRestockDialog,
              icon: const Icon(Icons.receipt_long, size: 18, color: _gold),
              label: const Text('Log Restock Memo'),
            ),
          ],
          if (restockMemos.isNotEmpty) ...[
            const SizedBox(height: 8),
            for (final memo in restockMemos.take(5))
              ListTile(
                contentPadding: EdgeInsets.zero,
                dense: true,
                title: Text(
                  '${memo['supplierName']} · ${memo['memoDate']}',
                  style: const TextStyle(fontWeight: FontWeight.w700),
                ),
                subtitle: Text(
                  '${(memo['items'] as List<dynamic>? ?? const []).length} items · ${(memo['paymentMethod'] ?? '').toString().toUpperCase()}',
                  style: const TextStyle(color: _muted, fontSize: 12),
                ),
                trailing: Text(
                  '₹${((memo['totalAmount'] as num?) ?? 0).toStringAsFixed(0)}',
                  style: const TextStyle(
                    color: _gold,
                    fontWeight: FontWeight.w800,
                  ),
                ),
              ),
          ],
        ]),
      if (store.canSell)
        FilledButton.icon(
          onPressed: saving ? null : () => editProduct(),
          icon: const Icon(Icons.add),
          label: const Text('Add New Product'),
        ),
      const SizedBox(height: 12),
      TextField(
        onChanged: (value) => setState(() => filter = value),
        decoration: const InputDecoration(
          labelText: 'Filter stock by name or code',
          prefixIcon: Icon(Icons.search),
        ),
      ),
      _adminSection(context, 'Full Rate Sheet (${store.catalog.length} items)', [
        if (matches.isEmpty) const Text('No matching products.'),
        for (final product in matches)
          ListTile(
            contentPadding: EdgeInsets.zero,
            title: Text(product.name),
            subtitle: Text(
              '${product.code} · ${stock(product)} in stock\nBuy ${money(product.buy)} · Sell ${money(product.price(Rate.noWarranty))} / ${money(product.price(Rate.warranty))}',
            ),
            trailing: !store.canSell
                ? null
                : IconButton(
                    tooltip: 'Edit ${product.name}',
                    onPressed: saving ? null : () => editProduct(product),
                    icon: const Icon(Icons.edit_outlined),
                  ),
          ),
      ]),
    ];
  }

  Future<void> editRules() async {
    final result = await _adminForm(
      context,
      'Store & Pricing Rules',
      {
        'Store name': store.storeName,
        'Currency symbol': store.currency,
        'No-warranty multiplier': '${store.noWarrantyMultiplier}',
        'Warranty multiplier': '${store.warrantyMultiplier}',
      },
      validate: (fields) {
        if (fields['Store name']!.isEmpty ||
            fields['Currency symbol']!.isEmpty ||
            fields['Currency symbol']!.length > 8) {
          return 'Enter a store name and a short currency symbol.';
        }
        for (final label in ['No-warranty multiplier', 'Warranty multiplier']) {
          final factor = double.tryParse(fields[label]!);
          if (factor == null ||
              !factor.isFinite ||
              factor <= 0 ||
              factor > 100) {
            return 'Enter multipliers above zero and up to 100.';
          }
        }
        return null;
      },
    );
    if (!mounted || result == null) return;
    final api = store.liveApi;
    if (api != null) {
      await saveLive(
        () => api.write('/api/settings', {
          'storeName': result['Store name'],
          'currencySymbol': result['Currency symbol'],
          'noWarMultiplier': double.parse(result['No-warranty multiplier']!),
          'warMultiplier': double.parse(result['Warranty multiplier']!),
        }),
      );
      return;
    }
    setState(() {
      store.storeName = result['Store name']!;
      store.currency = result['Currency symbol']!;
      store.noWarrantyMultiplier = double.parse(
        result['No-warranty multiplier']!,
      );
      store.warrantyMultiplier = double.parse(result['Warranty multiplier']!);
    });
    widget.onSettingsChanged();
  }

  List<Widget> settings() => [
    _adminSection(context, 'App & Updates', [
      _adminMetric('Installed version', 'v$appVersion'),
      if (widget.availableUpdate != null)
        _adminMetric('Latest available', widget.availableUpdate!.version),
      if (widget.onCheckForUpdate != null)
        FilledButton.icon(
          onPressed: checkingUpdate
              ? null
              : () async {
                  setState(() => checkingUpdate = true);
                  try {
                    await widget.onCheckForUpdate!();
                  } finally {
                    if (mounted) setState(() => checkingUpdate = false);
                  }
                },
          icon: checkingUpdate
              ? const SizedBox(
                  width: 18,
                  height: 18,
                  child: CircularProgressIndicator(strokeWidth: 2),
                )
              : const Icon(Icons.system_update),
          label: Text(
            checkingUpdate
                ? 'Checking for updates...'
                : widget.availableUpdate != null
                ? 'Install ${widget.availableUpdate!.version}'
                : 'Check for updates',
          ),
        ),
    ]),
    _adminSection(context, 'Store & Pricing Rules', [
      _adminMetric('Store name', store.storeName),
      _adminMetric('Display currency', store.currency),
      _adminMetric('No Warranty', '${store.noWarrantyMultiplier}×'),
      _adminMetric('Warranty', '${store.warrantyMultiplier}×'),
      if (store.canSell)
        OutlinedButton(
          onPressed: saving ? null : editRules,
          child: const Text('Edit store settings'),
        ),
    ]),
    _adminSection(context, 'Staff Accounts', [
      if (store.canSell)
        Text(
          store.readOnly
              ? 'Create a staff account and choose its access level.'
              : 'Create a demo account and choose its access level.',
          style: TextStyle(color: _muted),
        ),
      const SizedBox(height: 12),
      if (store.canSell)
        _StaffForm(
          existing: store.staff,
          onAdd: (account) async {
            final api = store.liveApi;
            if (api != null) {
              return saveLive(
                () => api.write('/api/users', {
                  'username': account.username,
                  'displayName': account.name,
                  'role': account.isAdmin ? 'admin' : 'executive',
                  'password': account.password,
                }, create: true),
              );
            }
            setState(() => store.staff.add(account));
            ScaffoldMessenger.of(context).showSnackBar(
              const SnackBar(content: Text('Staff account added.')),
            );
            return true;
          },
        ),
      const SizedBox(height: 20),
      Text(
        'Accounts (${store.staff.length})',
        style: Theme.of(context).textTheme.titleSmall,
      ),
      const SizedBox(height: 8),
      for (final staff in store.staff)
        Container(
          margin: const EdgeInsets.only(bottom: 8),
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(
            color: _background,
            border: Border.all(color: _border),
            borderRadius: BorderRadius.circular(6),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          staff.name,
                          style: const TextStyle(fontWeight: FontWeight.w800),
                        ),
                        Text(
                          '@${staff.username}',
                          style: const TextStyle(color: _muted, fontSize: 12),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(width: 8),
                  if (staff.username == widget.currentUser)
                    const Text(
                      'Current session',
                      style: TextStyle(color: _muted, fontSize: 12),
                    )
                  else if (store.canSell)
                    OutlinedButton(
                      style: OutlinedButton.styleFrom(
                        minimumSize: const Size(48, 48),
                      ),
                      onPressed: saving
                          ? null
                          : () {
                              final api = store.liveApi;
                              if (api == null) {
                                setState(() => staff.active = !staff.active);
                              } else if (staff.serverId != null) {
                                unawaited(
                                  saveLive(
                                    () => api.write(
                                      '/api/users/${staff.serverId}',
                                      {'isActive': !staff.active},
                                    ),
                                  ),
                                );
                              }
                            },
                      child: Text(staff.active ? 'Disable' : 'Enable'),
                    ),
                ],
              ),
              const SizedBox(height: 6),
              Wrap(
                spacing: 6,
                runSpacing: 6,
                children: [
                  _statusBadge(
                    staff.isAdmin ? 'Admin' : 'Executive',
                    staff.isAdmin ? _gold : _muted,
                  ),
                  _statusBadge(
                    staff.active ? 'Active' : 'Disabled',
                    staff.active
                        ? const Color(0xff9ae5b7)
                        : const Color(0xffffa9a4),
                  ),
                ],
              ),
            ],
          ),
        ),
    ]),
  ];

  @override
  Widget build(BuildContext context) => ListView(
    padding: const EdgeInsets.fromLTRB(16, 16, 16, 28),
    children: switch (widget.tab) {
      2 => stats(),
      3 => inventory(),
      4 => [
        _adminSection(context, 'Registered Bills Log', [
          OutlinedButton.icon(
            onPressed: () => copyBills(store.bills.reversed),
            icon: const Icon(Icons.copy),
            label: const Text('Copy bills CSV'),
          ),
          if (store.bills.isEmpty)
            Text(
              store.readOnly
                  ? 'No registered bills.'
                  : 'Bills from this demo session appear here.',
            ),
          for (final bill in store.bills.reversed) billRow(bill),
        ]),
      ],
      _ => settings(),
    },
  );
}

class _StaffForm extends StatefulWidget {
  const _StaffForm({required this.existing, required this.onAdd});
  final List<DemoStaff> existing;
  final Future<bool> Function(DemoStaff) onAdd;

  @override
  State<_StaffForm> createState() => _StaffFormState();
}

class _StaffFormState extends State<_StaffForm> {
  final form = GlobalKey<FormState>();
  String username = '', name = '', password = '';
  bool admin = false;
  bool submitting = false;

  Future<void> add() async {
    if (submitting || form.currentState?.validate() != true) return;
    form.currentState!.save();
    setState(() => submitting = true);
    final ok = await widget.onAdd(DemoStaff(username, name, admin, password));
    if (!mounted) return;
    if (ok) form.currentState!.reset();
    setState(() {
      submitting = false;
      if (ok) {
        admin = false;
        password = '';
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    final fields = [
      TextFormField(
        decoration: const InputDecoration(
          labelText: 'Username',
          hintText: 'e.g. rahul',
          counterText: '',
        ),
        maxLength: 40,
        onSaved: (value) => username = value!.trim().toLowerCase(),
        validator: (value) {
          final login = value?.trim().toLowerCase() ?? '';
          if (login.isEmpty) return 'Enter a username.';
          if (widget.existing.any((account) => account.username == login)) {
            return 'That username already exists.';
          }
          return null;
        },
      ),
      TextFormField(
        decoration: const InputDecoration(
          labelText: 'Display Name',
          hintText: 'e.g. Rahul Counter 2',
          counterText: '',
        ),
        maxLength: 60,
        onSaved: (value) => name = value!.trim(),
        validator: (value) =>
            value!.trim().isEmpty ? 'Enter a display name.' : null,
      ),
      TextFormField(
        obscureText: true,
        decoration: const InputDecoration(
          labelText: 'Password',
          hintText: 'Minimum 4 characters',
          counterText: '',
        ),
        maxLength: 100,
        onSaved: (value) => password = value!,
        validator: (value) =>
            value!.trim().length < 4 ? 'Enter at least 4 characters.' : null,
      ),
      DropdownButtonFormField<bool>(
        initialValue: false,
        decoration: const InputDecoration(labelText: 'Role'),
        items: const [
          DropdownMenuItem(value: false, child: Text('Executive')),
          DropdownMenuItem(value: true, child: Text('Admin')),
        ],
        onChanged: (value) => admin = value ?? false,
      ),
    ];
    return Form(
      key: form,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          LayoutBuilder(
            builder: (context, constraints) {
              final width = constraints.maxWidth >= 440
                  ? (constraints.maxWidth - 12) / 2
                  : constraints.maxWidth;
              return Wrap(
                spacing: 12,
                runSpacing: 12,
                children: [
                  for (final field in fields)
                    SizedBox(width: width, child: field),
                ],
              );
            },
          ),
          const SizedBox(height: 14),
          FilledButton.icon(
            onPressed: submitting ? null : add,
            icon: const Icon(Icons.person_add_alt_1),
            label: const Text('Add Staff'),
          ),
        ],
      ),
    );
  }
}

Widget _statusBadge(String label, Color color) => DecoratedBox(
  decoration: BoxDecoration(
    color: color.withValues(alpha: .12),
    borderRadius: BorderRadius.circular(6),
  ),
  child: Padding(
    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
    child: Text(
      label,
      style: TextStyle(color: color, fontSize: 11, fontWeight: FontWeight.w700),
    ),
  ),
);

Widget _statCard(String label, String value, IconData icon, {Color? color}) =>
    Container(
      constraints: const BoxConstraints(minHeight: 104),
      padding: const EdgeInsets.all(10),
      decoration: BoxDecoration(
        color: const Color(0xff222225),
        border: Border.all(color: _border),
        borderRadius: BorderRadius.circular(6),
      ),
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          Icon(icon, size: 17, color: color ?? _muted),
          const SizedBox(height: 4),
          Text(
            label,
            textAlign: TextAlign.center,
            style: const TextStyle(fontSize: 12, color: _muted),
          ),
          Text(
            value,
            textAlign: TextAlign.center,
            style: TextStyle(
              fontSize: 24,
              fontWeight: FontWeight.w800,
              color: color,
            ),
          ),
        ],
      ),
    );

class ExpensePanel extends StatefulWidget {
  const ExpensePanel({super.key, required this.store});
  final DemoStore store;

  @override
  State<ExpensePanel> createState() => _ExpensePanelState();
}

class _ExpensePanelState extends State<ExpensePanel> {
  DateTime month = DateTime(DateTime.now().year, DateTime.now().month);
  Future<List<DemoExpense>>? remoteExpenses;
  bool saving = false;

  @override
  void initState() {
    super.initState();
    remoteExpenses = widget.store.liveApi?.expenses(month);
  }

  void switchMonth(int delta) => setState(() {
    month = DateTime(month.year, month.month + delta);
    remoteExpenses = widget.store.liveApi?.expenses(month);
  });

  Future<void> changeExpense(DemoExpense row, {int? amount, bool? paid}) async {
    final api = widget.store.liveApi;
    if (api == null) {
      setState(() {
        row.amount = amount ?? row.amount;
        row.paid = paid ?? row.paid;
      });
      return;
    }
    final id = row.serverId;
    if (id == null || saving) return;
    setState(() => saving = true);
    try {
      await api.write('/api/dues', {
        'type': 'expense',
        'id': id,
        if (amount != null) 'amount': amount / 100,
        if (paid != null) 'status': paid ? 'paid' : 'due',
      });
      if (mounted) setState(() => remoteExpenses = api.expenses(month));
    } on PosApiException catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text(error.message)));
      }
    } finally {
      if (mounted) setState(() => saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (remoteExpenses != null) {
      return FutureBuilder<List<DemoExpense>>(
        future: remoteExpenses,
        builder: (context, snapshot) => snapshot.hasData
            ? expenseSection(context, snapshot.data!)
            : _adminSection(context, 'Monthly Expenses', [
                if (snapshot.hasError)
                  OutlinedButton(
                    onPressed: () => switchMonth(0),
                    child: const Text('Retry expenses'),
                  )
                else
                  const LinearProgressIndicator(),
              ]),
      );
    }
    return expenseSection(
      context,
      widget.store.expenses.putIfAbsent(
        month,
        () => [
          for (final name in ['Employee salary', 'Electricity', 'Rent'])
            DemoExpense(name),
        ],
      ),
    );
  }

  Widget expenseSection(BuildContext context, List<DemoExpense> expenses) {
    final amount = expenses.fold(0, (sum, row) => sum + row.amount);
    final unpaid = expenses
        .where((row) => !row.paid)
        .fold(0, (sum, row) => sum + row.amount);
    return _adminSection(context, 'Monthly Expenses', [
      Row(
        children: [
          IconButton(
            tooltip: 'Previous month',
            onPressed: saving ? null : () => switchMonth(-1),
            icon: const Icon(Icons.chevron_left),
          ),
          Expanded(
            child: Text(
              MaterialLocalizations.of(context).formatMonthYear(month),
              textAlign: TextAlign.center,
            ),
          ),
          IconButton(
            tooltip: 'Next month',
            onPressed: saving ? null : () => switchMonth(1),
            icon: const Icon(Icons.chevron_right),
          ),
        ],
      ),
      _adminMetric('Total', rupees(amount)),
      _adminMetric('Unpaid', rupees(unpaid)),
      for (final row in expenses)
        ListTile(
          contentPadding: EdgeInsets.zero,
          title: Text(row.name),
          subtitle: Text(
            '${rupees(row.amount)} · ${row.paid ? 'Paid' : 'Due'}',
          ),
          trailing: PopupMenuButton<String>(
            enabled: !saving,
            tooltip: 'Manage ${row.name}',
            itemBuilder: (_) => [
              const PopupMenuItem(value: 'edit', child: Text('Edit amount')),
              PopupMenuItem(
                value: 'status',
                child: Text(row.paid ? 'Mark due' : 'Mark paid'),
              ),
            ],
            onSelected: (action) async {
              if (action == 'status') {
                await changeExpense(row, paid: !row.paid);
                return;
              }
              final result = await _adminForm(
                context,
                row.name,
                {'Amount (₹)': _amountInput(row.amount)},
                validate: (values) => parseRupees(values['Amount (₹)']!) == null
                    ? 'Enter a valid amount.'
                    : null,
              );
              if (mounted && result != null) {
                await changeExpense(
                  row,
                  amount: parseRupees(result['Amount (₹)']!)!,
                );
              }
            },
          ),
        ),
    ]);
  }
}

String _amountInput(int amount) => (amount / 100).toStringAsFixed(2);

Widget _adminMetric(String label, String value) => Padding(
  padding: const EdgeInsets.symmetric(vertical: 5),
  child: Row(
    children: [
      Expanded(
        child: Text(label, style: const TextStyle(color: _muted)),
      ),
      const SizedBox(width: 8),
      Expanded(
        child: Text(
          value,
          textAlign: TextAlign.end,
          style: const TextStyle(fontWeight: FontWeight.w800),
        ),
      ),
    ],
  ),
);

Widget _adminSection(
  BuildContext context,
  String title,
  List<Widget> children,
) => Card(
  margin: const EdgeInsets.only(bottom: 14, top: 8),
  child: Padding(
    padding: const EdgeInsets.all(16),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (title.isNotEmpty) ...[
          Text(title, style: Theme.of(context).textTheme.titleLarge),
          const SizedBox(height: 8),
        ],
        ...children,
      ],
    ),
  ),
);

Future<Map<String, String>?> _adminForm(
  BuildContext context,
  String title,
  Map<String, String> initial, {
  required String? Function(Map<String, String>) validate,
}) {
  final values = Map.of(initial);
  String? error;
  return showDialog<Map<String, String>>(
    context: context,
    builder: (context) => StatefulBuilder(
      builder: (context, update) => AlertDialog(
        scrollable: true,
        title: Text(title),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            for (final entry in initial.entries)
              Padding(
                padding: const EdgeInsets.only(bottom: 8),
                child: TextFormField(
                  initialValue: entry.value,
                  decoration: InputDecoration(labelText: entry.key),
                  onChanged: (value) => values[entry.key] = value.trim(),
                ),
              ),
            if (error != null)
              Text(
                error!,
                style: TextStyle(color: Theme.of(context).colorScheme.error),
              ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () {
              final issue = validate(values);
              if (issue != null) {
                update(() => error = issue);
              } else {
                Navigator.pop(context, values);
              }
            },
            child: const Text('Save'),
          ),
        ],
      ),
    ),
  );
}
