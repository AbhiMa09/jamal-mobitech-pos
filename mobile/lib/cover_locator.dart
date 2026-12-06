part of 'main.dart';

const _cutoutShortLabels = <String, String>{
  'left_3_circle': '3 Circles Left',
  'iphone_cutout': 'iPhone Cutout',
  'left_3_vertical_samsung': 'Samsung 3-Cam',
  'left_4_circle': '4-Cam Circle',
  'center_4_circle': 'Center 4-Cam',
  'squircle': 'Squircle',
  'left_blank_square': 'Blank Square',
  'left_blank_rect': 'Blank Rect',
  'left_2_camera': '2-Cam Left',
  'left_2_camera_top_flash': '2-Cam + Flash',
  'left_2_camera_old': '2-Cam Old',
  'horizontal_4_camera': 'Horizontal 4',
  'left_3_asymmetric_flash': '3-Cam + Flash',
  'old_models_fingerprint': 'Old + Finger',
  'left_4_circle_old': '4-Cam Old',
  'assorted_edge_reno': 'Edge / Reno',
  'random_unique': 'Random Shape',
  'non_cover_slot': 'Torches',
};

class CoverRackItem {
  CoverRackItem({
    required this.model,
    required this.qty,
    required this.combined,
  });
  final String model;
  int qty;
  final List<String> combined;

  factory CoverRackItem.fromJson(Map<String, dynamic> json) => CoverRackItem(
    model: json['model']?.toString() ?? '',
    qty: (json['qty'] as num?)?.toInt() ?? 0,
    combined: [
      for (final c in (json['combined'] as List<dynamic>? ?? const []))
        c.toString(),
    ],
  );
}

class CoverRack {
  CoverRack({
    required this.rackId,
    required this.line,
    required this.position,
    required this.cutoutTag,
    required this.cutoutDesc,
    required this.items,
    this.colSpan = 1,
  });
  final String rackId;
  final int line;
  final int position;
  final String cutoutTag;
  final String cutoutDesc;
  final List<CoverRackItem> items;
  int colSpan;

  int get totalUnits => items.fold(0, (sum, i) => sum + i.qty);

  factory CoverRack.fromJson(Map<String, dynamic> json) => CoverRack(
    rackId: json['rack_id']?.toString() ?? '',
    line: (json['line'] as num?)?.toInt() ?? 1,
    position: (json['position'] as num?)?.toInt() ?? 1,
    cutoutTag: json['cutout_tag']?.toString() ?? '',
    cutoutDesc: json['cutout_desc']?.toString() ?? '',
    items: [
      for (final item in (json['items'] as List<dynamic>? ?? const []))
        CoverRackItem.fromJson(item as Map<String, dynamic>),
    ],
  );
}

class _CoverMatch {
  const _CoverMatch({
    required this.rack,
    required this.item,
    required this.score,
  });
  final CoverRack rack;
  final CoverRackItem item;
  final int score;
}

class _CutoutIcon extends StatelessWidget {
  const _CutoutIcon({required this.tag, this.size = 34});
  final String tag;
  final double size;

  @override
  Widget build(BuildContext context) => SizedBox(
    width: size * 0.78,
    height: size,
    child: CustomPaint(painter: _CutoutPainter(tag)),
  );
}

class _CutoutPainter extends CustomPainter {
  const _CutoutPainter(this.tag);
  final String tag;

  @override
  void paint(Canvas canvas, Size size) {
    final w = size.width;
    final h = size.height;
    final bodyPaint = Paint()..color = const Color(0xff0f0f11);
    final bodyBorder = Paint()
      ..color = const Color(0xff52525b)
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1.5;
    final islandPaint = Paint()..color = const Color(0xff1f1f24);
    final cutoutStroke = Paint()
      ..color = _gold
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1.4;
    final lensPaint = Paint()..color = _gold;
    final flashPaint = Paint()..color = Colors.white;

    final bodyRect = RRect.fromRectAndRadius(
      Rect.fromLTWH(w * 0.08, h * 0.04, w * 0.84, h * 0.92),
      Radius.circular(w * 0.16),
    );
    canvas.drawRRect(bodyRect, bodyPaint);
    canvas.drawRRect(bodyRect, bodyBorder);

    void drawIsland(Rect rect, double radius) {
      final rr = RRect.fromRectAndRadius(rect, Radius.circular(radius));
      canvas.drawRRect(rr, islandPaint);
      canvas.drawRRect(rr, cutoutStroke);
    }

    void lens(double cx, double cy, double r, [Paint? p]) {
      canvas.drawCircle(Offset(w * cx, h * cy), w * r, p ?? lensPaint);
    }

    switch (tag) {
      case 'left_3_circle':
        drawIsland(Rect.fromLTWH(w * 0.18, h * 0.11, w * 0.28, h * 0.44), w * 0.14);
        lens(0.32, 0.20, 0.065);
        lens(0.32, 0.33, 0.065);
        lens(0.32, 0.46, 0.065);
      case 'iphone_cutout':
        drawIsland(Rect.fromLTWH(w * 0.18, h * 0.11, w * 0.38, h * 0.28), w * 0.08);
        lens(0.29, 0.19, 0.06);
        lens(0.29, 0.31, 0.06);
        lens(0.45, 0.25, 0.06);
      case 'left_3_vertical_samsung':
        lens(0.29, 0.18, 0.065);
        lens(0.29, 0.31, 0.065);
        lens(0.29, 0.44, 0.065);
        lens(0.44, 0.245, 0.035, flashPaint);
      case 'left_4_circle':
        canvas.drawCircle(Offset(w * 0.36, h * 0.26), w * 0.21, islandPaint);
        canvas.drawCircle(Offset(w * 0.36, h * 0.26), w * 0.21, cutoutStroke);
        lens(0.29, 0.21, 0.05);
        lens(0.43, 0.21, 0.05);
        lens(0.29, 0.31, 0.05);
        lens(0.43, 0.31, 0.05);
      case 'center_4_circle':
        canvas.drawCircle(Offset(w * 0.50, h * 0.29), w * 0.24, islandPaint);
        canvas.drawCircle(Offset(w * 0.50, h * 0.29), w * 0.24, cutoutStroke);
        lens(0.42, 0.23, 0.052);
        lens(0.58, 0.23, 0.052);
        lens(0.42, 0.35, 0.052);
        lens(0.58, 0.35, 0.052);
      case 'squircle':
        drawIsland(Rect.fromLTWH(w * 0.18, h * 0.11, w * 0.38, h * 0.28), w * 0.13);
        lens(0.30, 0.20, 0.048);
        lens(0.44, 0.20, 0.048);
        lens(0.30, 0.31, 0.048);
      case 'left_blank_square':
        drawIsland(Rect.fromLTWH(w * 0.18, h * 0.11, w * 0.36, h * 0.26), w * 0.05);
      case 'left_blank_rect':
        drawIsland(Rect.fromLTWH(w * 0.18, h * 0.11, w * 0.50, h * 0.26), w * 0.06);
      case 'left_2_camera':
      case 'left_2_camera_old':
        drawIsland(Rect.fromLTWH(w * 0.18, h * 0.11, w * 0.24, h * 0.32), w * 0.12);
        lens(0.30, 0.20, 0.06);
        lens(0.30, 0.34, 0.06);
      case 'left_2_camera_top_flash':
        drawIsland(Rect.fromLTWH(w * 0.18, h * 0.11, w * 0.24, h * 0.32), w * 0.12);
        lens(0.30, 0.20, 0.06);
        lens(0.30, 0.34, 0.06);
        lens(0.54, 0.17, 0.04, flashPaint);
      case 'horizontal_4_camera':
        drawIsland(Rect.fromLTWH(w * 0.16, h * 0.13, w * 0.68, h * 0.16), w * 0.08);
        lens(0.26, 0.21, 0.045);
        lens(0.42, 0.21, 0.045);
        lens(0.58, 0.21, 0.045);
        lens(0.74, 0.21, 0.045);
      case 'left_3_asymmetric_flash':
        lens(0.29, 0.19, 0.072);
        lens(0.29, 0.33, 0.072);
        lens(0.29, 0.45, 0.045);
        lens(0.47, 0.26, 0.038, flashPaint);
      case 'old_models_fingerprint':
      case 'left_4_circle_old':
        drawIsland(Rect.fromLTWH(w * 0.18, h * 0.11, w * 0.30, h * 0.24), w * 0.06);
        lens(0.27, 0.19, 0.045);
        lens(0.39, 0.19, 0.045);
        lens(0.27, 0.28, 0.045);
        lens(0.39, 0.28, 0.045);
        canvas.drawCircle(Offset(w * 0.50, h * 0.45), w * 0.08, islandPaint);
        canvas.drawCircle(
          Offset(w * 0.50, h * 0.45),
          w * 0.08,
          Paint()
            ..color = Colors.white70
            ..style = PaintingStyle.stroke
            ..strokeWidth = 1.2,
        );
      case 'non_cover_slot':
        drawIsland(Rect.fromLTWH(w * 0.36, h * 0.22, w * 0.28, h * 0.52), w * 0.08);
        lens(0.50, 0.25, 0.09);
      default:
        drawIsland(Rect.fromLTWH(w * 0.18, h * 0.11, w * 0.32, h * 0.30), w * 0.10);
        lens(0.34, 0.22, 0.065);
        lens(0.34, 0.34, 0.045, flashPaint);
    }
  }

  @override
  bool shouldRepaint(covariant _CutoutPainter oldDelegate) =>
      oldDelegate.tag != tag;
}

class CoverLocatorPage extends StatefulWidget {
  const CoverLocatorPage({
    super.key,
    required this.canSell,
    required this.onAddCoverToBill,
    this.initialQuery = '',
  });

  final bool canSell;
  final void Function(String model, String rackId) onAddCoverToBill;
  final String initialQuery;

  @override
  State<CoverLocatorPage> createState() => _CoverLocatorPageState();
}

class _CoverLocatorPageState extends State<CoverLocatorPage> {
  final searchController = TextEditingController();
  List<CoverRack> racks = [];
  Map<String, String> cutoutDescs = {};
  late String query = widget.initialQuery;
  String? selectedCutout;
  bool loading = true;
  bool shuffleMode = false;
  String? swapSourceRackId;

  @override
  void initState() {
    super.initState();
    if (widget.initialQuery.isNotEmpty) {
      searchController.text = widget.initialQuery;
    }
    unawaited(_loadInventory());
  }

  @override
  void dispose() {
    searchController.dispose();
    super.dispose();
  }

  Future<void> _loadInventory() async {
    try {
      final raw = await rootBundle.loadString('assets/coverInventory.json');
      final decoded = jsonDecode(raw) as Map<String, dynamic>;
      final loadedRacks = [
        for (final r in (decoded['racks'] as List<dynamic>? ?? const []))
          CoverRack.fromJson(r as Map<String, dynamic>),
      ];
      final descs = <String, String>{};
      final cutouts =
          decoded['visual_cutout_lookup'] as Map<String, dynamic>? ?? {};
      for (final entry in cutouts.entries) {
        final desc = (entry.value as Map<String, dynamic>)['description'];
        if (desc is String) descs[entry.key] = desc;
      }
      if (!mounted) return;
      setState(() {
        racks = loadedRacks;
        cutoutDescs = descs;
        loading = false;
      });
    } catch (_) {
      if (mounted) setState(() => loading = false);
    }
  }

  List<_CoverMatch> get searchMatches {
    final q = query.trim().toLowerCase();
    if (q.isEmpty) return const [];
    final tokens = q.split(RegExp(r'\s+')).where((t) => t.isNotEmpty).toList();
    final matches = <_CoverMatch>[];
    for (final rack in racks) {
      for (final item in rack.items) {
        final haystack = [
          item.model,
          ...item.combined,
          rack.rackId,
          rack.cutoutDesc,
        ].join(' ').toLowerCase();
        if (!tokens.every(haystack.contains)) continue;
        final lower = item.model.toLowerCase();
        final score = lower == q
            ? 100
            : lower.startsWith(q)
            ? 80
            : lower.contains(q)
            ? 50
            : 20;
        matches.add(_CoverMatch(rack: rack, item: item, score: score));
      }
    }
    matches.sort((a, b) {
      final s = b.score.compareTo(a.score);
      if (s != 0) return s;
      return a.rack.rackId.compareTo(b.rack.rackId);
    });
    return matches.take(35).toList();
  }

  Set<String> get highlightedRackIds {
    if (query.trim().isNotEmpty) {
      return {for (final m in searchMatches) m.rack.rackId};
    }
    if (selectedCutout != null) {
      return {
        for (final r in racks)
          if (r.cutoutTag == selectedCutout) r.rackId,
      };
    }
    return const {};
  }

  void _sellFromRack(CoverRack rack, CoverRackItem item) {
    if (item.qty <= 0) return;
    HapticFeedback.mediumImpact();
    setState(() => item.qty -= 1);
    widget.onAddCoverToBill(item.model, rack.rackId);
  }

  Future<void> _openAddBlockDialog() async {
    final idController = TextEditingController();
    var cutout = 'left_2_camera';
    var span = 1;
    try {
      await showDialog<void>(
        context: context,
        builder: (dialogContext) => StatefulBuilder(
          builder: (dialogContext, setDialogState) => AlertDialog(
            title: const Text('Add Rack Block'),
            content: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                TextField(
                  controller: idController,
                  textCapitalization: TextCapitalization.characters,
                  decoration: const InputDecoration(
                    labelText: 'Rack ID (e.g. L4-R10)',
                    isDense: true,
                  ),
                ),
                const SizedBox(height: 12),
                DropdownButtonFormField<String>(
                  initialValue: cutout,
                  decoration: const InputDecoration(
                    labelText: 'Camera Cutout',
                    isDense: true,
                  ),
                  items: [
                    for (final e in _cutoutShortLabels.entries)
                      DropdownMenuItem(value: e.key, child: Text(e.value)),
                  ],
                  onChanged: (v) {
                    if (v != null) setDialogState(() => cutout = v);
                  },
                ),
                const SizedBox(height: 12),
                Row(
                  children: [
                    const Text('Block width:', style: TextStyle(fontSize: 13)),
                    const Spacer(),
                    ChoiceChip(
                      label: const Text('1×'),
                      selected: span == 1,
                      onSelected: (_) => setDialogState(() => span = 1),
                    ),
                    const SizedBox(width: 8),
                    ChoiceChip(
                      label: const Text('2×'),
                      selected: span == 2,
                      onSelected: (_) => setDialogState(() => span = 2),
                    ),
                  ],
                ),
              ],
            ),
            actions: [
              TextButton(
                onPressed: () => Navigator.pop(dialogContext),
                child: const Text('Cancel'),
              ),
              FilledButton(
                onPressed: () {
                  final id = idController.text.trim().toUpperCase();
                  if (id.isEmpty) return;
                  if (racks.any((r) => r.rackId.toUpperCase() == id)) return;
                  setState(() {
                    racks.add(
                      CoverRack(
                        rackId: id,
                        line: 4,
                        position: racks.length + 1,
                        cutoutTag: cutout,
                        cutoutDesc: _cutoutShortLabels[cutout] ?? cutout,
                        items: [],
                        colSpan: span,
                      ),
                    );
                  });
                  Navigator.pop(dialogContext);
                },
                child: const Text('Add Block'),
              ),
            ],
          ),
        ),
      );
    } finally {
      idController.dispose();
    }
  }

  Future<void> _openRackSheet(CoverRack rack) async {
    HapticFeedback.selectionClick();
    final modelController = TextEditingController();
    final qtyController = TextEditingController(text: '1');
    try {
      await showModalBottomSheet<void>(
        context: context,
        showDragHandle: true,
        isScrollControlled: true,
        backgroundColor: _panel,
        shape: const RoundedRectangleBorder(
          borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
        ),
        builder: (sheetContext) => StatefulBuilder(
          builder: (sheetContext, setSheetState) => SafeArea(
            child: Padding(
              padding: EdgeInsets.only(
                bottom: MediaQuery.viewInsetsOf(sheetContext).bottom,
              ),
              child: DraggableScrollableSheet(
                expand: false,
                initialChildSize: 0.7,
                minChildSize: 0.4,
                maxChildSize: 0.92,
                builder: (context, scrollController) => Padding(
                  padding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Row(
                    children: [
                      _CutoutIcon(tag: rack.cutoutTag, size: 42),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              children: [
                                Text(
                                  rack.rackId,
                                  style: const TextStyle(
                                    fontSize: 18,
                                    fontWeight: FontWeight.w800,
                                  ),
                                ),
                                const SizedBox(width: 8),
                                _statusBadge(
                                  'Line ${rack.line} · Peg ${rack.position}',
                                  _gold,
                                ),
                              ],
                            ),
                            const SizedBox(height: 2),
                            Text(
                              '${rack.cutoutDesc} · ${rack.totalUnits} units',
                              style: const TextStyle(
                                color: _muted,
                                fontSize: 12,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 12),
                  const Divider(height: 1, color: _border),
                  const SizedBox(height: 8),
                  Expanded(
                    child: ListView.separated(
                      controller: scrollController,
                      itemCount: rack.items.length,
                      separatorBuilder: (_, _) => const SizedBox(height: 8),
                      itemBuilder: (context, index) {
                        final item = rack.items[index];
                        return Container(
                          padding: const EdgeInsets.all(12),
                          decoration: BoxDecoration(
                            color: _background,
                            borderRadius: BorderRadius.circular(6),
                            border: Border.all(color: _border),
                          ),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Row(
                                children: [
                                  Expanded(
                                    child: Text(
                                      item.model,
                                      style: const TextStyle(
                                        fontWeight: FontWeight.w700,
                                        fontSize: 15,
                                      ),
                                    ),
                                  ),
                                  _statusBadge(
                                    'Qty: ${item.qty}',
                                    item.qty > 0
                                        ? const Color(0xff9ae5b7)
                                        : const Color(0xffffa9a4),
                                  ),
                                ],
                              ),
                              if (item.combined.isNotEmpty) ...[
                                const SizedBox(height: 4),
                                Text(
                                  'Fits: ${item.combined.join(', ')}',
                                  style: const TextStyle(
                                    color: _muted,
                                    fontSize: 12,
                                  ),
                                ),
                              ],
                              const SizedBox(height: 10),
                              Row(
                                children: [
                                  IconButton.outlined(
                                    onPressed: item.qty > 0
                                        ? () {
                                            HapticFeedback.selectionClick();
                                            setState(() => item.qty -= 1);
                                            setSheetState(() {});
                                          }
                                        : null,
                                    icon: const Icon(Icons.remove),
                                  ),
                                  Padding(
                                    padding: const EdgeInsets.symmetric(
                                      horizontal: 10,
                                    ),
                                    child: Text(
                                      '${item.qty}',
                                      style: const TextStyle(
                                        color: _gold,
                                        fontSize: 16,
                                        fontWeight: FontWeight.w800,
                                      ),
                                    ),
                                  ),
                                  IconButton.outlined(
                                    onPressed: () {
                                      HapticFeedback.selectionClick();
                                      setState(() => item.qty += 1);
                                      setSheetState(() {});
                                    },
                                    icon: const Icon(Icons.add),
                                  ),
                                  const Spacer(),
                                  if (widget.canSell &&
                                      rack.cutoutTag != 'non_cover_slot')
                                    FilledButton.icon(
                                      onPressed: item.qty > 0
                                          ? () {
                                              Navigator.pop(sheetContext);
                                              _sellFromRack(rack, item);
                                            }
                                          : null,
                                      icon: const Icon(Icons.add_shopping_cart),
                                      label: const Text('Bill ₹120'),
                                    ),
                                ],
                              ),
                            ],
                          ),
                        );
                      },
                    ),
                  ),
                  const SizedBox(height: 10),
                  Container(
                    padding: const EdgeInsets.all(12),
                    decoration: BoxDecoration(
                      color: _background,
                      borderRadius: BorderRadius.circular(6),
                      border: Border.all(color: _border),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          'Add model to ${rack.rackId}',
                          style: const TextStyle(
                            color: _gold,
                            fontSize: 12,
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                        const SizedBox(height: 8),
                        Row(
                          children: [
                            Expanded(
                              child: TextField(
                                controller: modelController,
                                textCapitalization: TextCapitalization.words,
                                decoration: const InputDecoration(
                                  hintText: 'Model (e.g. Nothing 2a)',
                                  isDense: true,
                                  contentPadding: EdgeInsets.symmetric(
                                    horizontal: 12,
                                    vertical: 10,
                                  ),
                                ),
                              ),
                            ),
                            const SizedBox(width: 8),
                            SizedBox(
                              width: 58,
                              child: TextField(
                                controller: qtyController,
                                keyboardType: TextInputType.number,
                                textAlign: TextAlign.center,
                                decoration: const InputDecoration(
                                  hintText: 'Qty',
                                  isDense: true,
                                  contentPadding: EdgeInsets.symmetric(
                                    horizontal: 8,
                                    vertical: 10,
                                  ),
                                ),
                              ),
                            ),
                            const SizedBox(width: 8),
                            FilledButton(
                              onPressed: () {
                                final name = modelController.text.trim();
                                if (name.isEmpty) return;
                                final parsedQty =
                                    int.tryParse(qtyController.text.trim()) ??
                                    1;
                                final addQty = parsedQty < 1 ? 1 : parsedQty;
                                HapticFeedback.selectionClick();
                                setState(() {
                                  final existingIdx = rack.items.indexWhere(
                                    (i) =>
                                        i.model.toLowerCase() ==
                                        name.toLowerCase(),
                                  );
                                  if (existingIdx >= 0) {
                                    rack.items[existingIdx].qty += addQty;
                                  } else {
                                    rack.items.add(
                                      CoverRackItem(
                                        model: name,
                                        qty: addQty,
                                        combined: const [],
                                      ),
                                    );
                                  }
                                });
                                setSheetState(() {});
                                modelController.clear();
                                qtyController.text = '1';
                              },
                              child: const Text('Add'),
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    ),
    );
    } finally {
      modelController.dispose();
      qtyController.dispose();
    }
  }

  @override
  Widget build(BuildContext context) {
    if (loading) {
      return const Center(child: CircularProgressIndicator());
    }
    final matches = searchMatches;
    final highlighted = highlightedRackIds;
    final cutoutTags = cutoutDescs.keys
        .where((t) => t != 'non_cover_slot')
        .toList();

    return Column(
      children: [
        Expanded(
          child: ListView(
            keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 12),
            children: [
              if (query.trim().isNotEmpty) ...[
                Text(
                  '${matches.length} cover match${matches.length == 1 ? '' : 'es'}',
                  style: const TextStyle(
                    color: _gold,
                    fontWeight: FontWeight.w800,
                    fontSize: 13,
                  ),
                ),
                const SizedBox(height: 8),
                if (matches.isEmpty)
                  const Padding(
                    padding: EdgeInsets.symmetric(vertical: 20),
                    child: Center(
                      child: Text(
                        'No model found. Tap a camera cutout shape below!',
                        style: TextStyle(color: _muted),
                      ),
                    ),
                  ),
                for (final m in matches)
                  Container(
                    margin: const EdgeInsets.only(bottom: 10),
                    padding: const EdgeInsets.all(14),
                    decoration: BoxDecoration(
                      color: _panel,
                      borderRadius: BorderRadius.circular(6),
                      border: Border.all(color: _gold.withAlpha(110)),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            _CutoutIcon(tag: m.rack.cutoutTag, size: 36),
                            const SizedBox(width: 10),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Wrap(
                                    spacing: 6,
                                    runSpacing: 4,
                                    children: [
                                      _statusBadge(
                                        'Line ${m.rack.line} • Rack ${m.rack.position} (${m.rack.rackId})',
                                        _gold,
                                      ),
                                      _statusBadge(
                                        'Qty: ${m.item.qty}',
                                        m.item.qty > 0
                                            ? const Color(0xff9ae5b7)
                                            : const Color(0xffffa9a4),
                                      ),
                                    ],
                                  ),
                                  const SizedBox(height: 4),
                                  Text(
                                    m.item.model,
                                    style: const TextStyle(
                                      fontSize: 16,
                                      fontWeight: FontWeight.w800,
                                    ),
                                  ),
                                  if (m.item.combined.isNotEmpty)
                                    Text(
                                      'Fits: ${m.item.combined.join(', ')}',
                                      style: const TextStyle(
                                        color: _muted,
                                        fontSize: 12,
                                      ),
                                    ),
                                ],
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 10),
                        Row(
                          children: [
                            if (widget.canSell &&
                                m.rack.cutoutTag != 'non_cover_slot')
                              Expanded(
                                child: FilledButton.icon(
                                  onPressed: m.item.qty > 0
                                      ? () => _sellFromRack(m.rack, m.item)
                                      : null,
                                  icon: const Icon(Icons.add_shopping_cart),
                                  label: const Text('Sell & Bill ₹120 (-1)'),
                                ),
                              ),
                            if (widget.canSell) const SizedBox(width: 8),
                            OutlinedButton(
                              style: OutlinedButton.styleFrom(
                                minimumSize: const Size(48, 48),
                              ),
                              onPressed: () => _openRackSheet(m.rack),
                              child: Text('Open ${m.rack.rackId}'),
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),
                const SizedBox(height: 8),
              ],

              // Lego-Style Dynamic Shop Wall Grid Map
              Row(
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          'Shop Rack Wall (${racks.length} Blocks)',
                          style: const TextStyle(
                            fontSize: 16,
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                        if (shuffleMode)
                          const Text(
                            'Tap 2 blocks to swap · Tap 1×/2× to resize',
                            style: TextStyle(color: _gold, fontSize: 11),
                          ),
                      ],
                    ),
                  ),
                  if (selectedCutout != null)
                    TextButton(
                      onPressed: () => setState(() => selectedCutout = null),
                      child: const Text('Clear'),
                    ),
                  OutlinedButton.icon(
                    style: OutlinedButton.styleFrom(
                      backgroundColor: shuffleMode
                          ? const Color(0xff29220d)
                          : _panel,
                      side: BorderSide(
                        color: shuffleMode ? _gold : _border,
                      ),
                      padding: const EdgeInsets.symmetric(
                        horizontal: 10,
                        vertical: 6,
                      ),
                      minimumSize: const Size(0, 36),
                    ),
                    onPressed: () => setState(() {
                      shuffleMode = !shuffleMode;
                      swapSourceRackId = null;
                    }),
                    icon: Icon(
                      Icons.swap_horiz,
                      size: 16,
                      color: shuffleMode ? _gold : _muted,
                    ),
                    label: Text(
                      shuffleMode ? 'Done' : 'Shuffle',
                      style: TextStyle(
                        fontSize: 12,
                        color: shuffleMode ? _gold : Colors.white,
                      ),
                    ),
                  ),
                  const SizedBox(width: 6),
                  OutlinedButton.icon(
                    style: OutlinedButton.styleFrom(
                      backgroundColor: _panel,
                      side: const BorderSide(color: _border),
                      padding: const EdgeInsets.symmetric(
                        horizontal: 10,
                        vertical: 6,
                      ),
                      minimumSize: const Size(0, 36),
                    ),
                    onPressed: _openAddBlockDialog,
                    icon: const Icon(Icons.add, size: 16, color: _gold),
                    label: const Text(
                      'Block',
                      style: TextStyle(
                        fontSize: 12,
                        color: Colors.white,
                      ),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 10),
              LayoutBuilder(
                builder: (context, constraints) {
                  const spacing = 8.0;
                  final unitWidth = (constraints.maxWidth - spacing * 2) / 3;
                  return Wrap(
                    spacing: spacing,
                    runSpacing: spacing,
                    children: [
                      for (final rack in racks)
                        SizedBox(
                          width: rack.colSpan == 2
                              ? unitWidth * 2 + spacing
                              : unitWidth,
                          height: 96,
                          child: InkWell(
                            onTap: () {
                              if (!shuffleMode) {
                                unawaited(_openRackSheet(rack));
                                return;
                              }
                              HapticFeedback.selectionClick();
                              setState(() {
                                if (swapSourceRackId == null) {
                                  swapSourceRackId = rack.rackId;
                                } else if (swapSourceRackId == rack.rackId) {
                                  swapSourceRackId = null;
                                } else {
                                  final fromIdx = racks.indexWhere(
                                    (r) => r.rackId == swapSourceRackId,
                                  );
                                  final toIdx = racks.indexWhere(
                                    (r) => r.rackId == rack.rackId,
                                  );
                                  if (fromIdx >= 0 && toIdx >= 0) {
                                    final moved = racks.removeAt(fromIdx);
                                    racks.insert(toIdx, moved);
                                  }
                                  swapSourceRackId = null;
                                }
                              });
                            },
                            borderRadius: BorderRadius.circular(6),
                            child: Container(
                              padding: const EdgeInsets.all(8),
                              decoration: BoxDecoration(
                                color: swapSourceRackId == rack.rackId ||
                                        highlighted.contains(rack.rackId)
                                    ? const Color(0xff29220d)
                                    : _panel,
                                borderRadius: BorderRadius.circular(6),
                                border: Border.all(
                                  color: swapSourceRackId == rack.rackId ||
                                          highlighted.contains(rack.rackId)
                                      ? _gold
                                      : _border,
                                  width: swapSourceRackId == rack.rackId ||
                                          highlighted.contains(rack.rackId)
                                      ? 2
                                      : 1,
                                ),
                              ),
                              child: Column(
                                mainAxisAlignment:
                                    MainAxisAlignment.spaceBetween,
                                children: [
                                  Row(
                                    mainAxisAlignment:
                                        MainAxisAlignment.spaceBetween,
                                    children: [
                                      Text(
                                        rack.rackId,
                                        style: TextStyle(
                                          fontSize: 11,
                                          fontWeight: FontWeight.w800,
                                          color: highlighted.contains(
                                                    rack.rackId,
                                                  ) ||
                                                  swapSourceRackId ==
                                                      rack.rackId
                                              ? _gold
                                              : Colors.white,
                                        ),
                                      ),
                                      Row(
                                        children: [
                                          if (shuffleMode)
                                            GestureDetector(
                                              onTap: () => setState(() {
                                                rack.colSpan =
                                                    rack.colSpan == 2 ? 1 : 2;
                                              }),
                                              child: Container(
                                                margin: const EdgeInsets.only(
                                                  right: 4,
                                                ),
                                                padding:
                                                    const EdgeInsets.symmetric(
                                                      horizontal: 5,
                                                      vertical: 1,
                                                    ),
                                                decoration: BoxDecoration(
                                                  color: _background,
                                                  border: Border.all(
                                                    color: _border,
                                                  ),
                                                  borderRadius:
                                                      BorderRadius.circular(6),
                                                ),
                                                child: Text(
                                                  '${rack.colSpan}×',
                                                  style: const TextStyle(
                                                    fontSize: 9,
                                                    fontWeight: FontWeight.w800,
                                                    color: _gold,
                                                  ),
                                                ),
                                              ),
                                            ),
                                          Text(
                                            '${rack.totalUnits}',
                                            style: const TextStyle(
                                              fontSize: 11,
                                              fontWeight: FontWeight.w700,
                                              color: _muted,
                                            ),
                                          ),
                                        ],
                                      ),
                                    ],
                                  ),
                                  _CutoutIcon(tag: rack.cutoutTag, size: 30),
                                  Text(
                                    _cutoutShortLabels[rack.cutoutTag] ??
                                        rack.cutoutTag,
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: const TextStyle(
                                      fontSize: 10,
                                      color: _muted,
                                      fontWeight: FontWeight.w600,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ),
                        ),
                    ],
                  );
                },
              ),
            ],
          ),
        ),

        // Bottom Thumb-Zone Dock: Visual Cutout Chips + Model Search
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
              SizedBox(
                height: 46,
                child: ListView.separated(
                  scrollDirection: Axis.horizontal,
                  itemCount: cutoutTags.length,
                  separatorBuilder: (_, _) => const SizedBox(width: 8),
                  itemBuilder: (context, index) {
                    final tag = cutoutTags[index];
                    final active = selectedCutout == tag;
                    return ChoiceChip(
                      materialTapTargetSize: MaterialTapTargetSize.padded,
                      avatar: _CutoutIcon(tag: tag, size: 22),
                      label: Text(_cutoutShortLabels[tag] ?? tag),
                      labelStyle: TextStyle(
                        fontWeight: FontWeight.w700,
                        fontSize: 12,
                        color: active ? Colors.black : _muted,
                      ),
                      showCheckmark: false,
                      selectedColor: _gold,
                      backgroundColor: _panel,
                      selected: active,
                      onSelected: (_) {
                        HapticFeedback.selectionClick();
                        setState(() {
                          selectedCutout = active ? null : tag;
                          if (selectedCutout != null) {
                            query = '';
                            searchController.clear();
                          }
                        });
                      },
                    );
                  },
                ),
              ),
              const SizedBox(height: 8),
              TextField(
                controller: searchController,
                onChanged: (value) {
                  setState(() {
                    query = value;
                    if (value.trim().isNotEmpty) selectedCutout = null;
                  });
                },
                decoration: InputDecoration(
                  labelText: 'Search cover model (e.g. V50, Note 12, A54)',
                  prefixIcon: const Icon(Icons.search),
                  suffixIcon: query.isEmpty
                      ? null
                      : IconButton(
                          tooltip: 'Clear cover search',
                          icon: const Icon(Icons.close, size: 19),
                          onPressed: () {
                            searchController.clear();
                            setState(() => query = '');
                          },
                        ),
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }
}
