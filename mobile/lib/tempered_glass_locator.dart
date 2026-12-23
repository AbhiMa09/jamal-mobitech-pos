part of 'main.dart';

class ScreenGuardBox {
  const ScreenGuardBox({
    required this.shelf,
    required this.column,
    required this.position,
    required this.boxCode,
    required this.models,
  });

  final String shelf;
  final int column;
  final String position;
  final String boxCode;
  final List<String> models;

  String get keyId => '$shelf|$column|$position|$boxCode';

  factory ScreenGuardBox.fromJson(Map<String, dynamic> json) => ScreenGuardBox(
    shelf: json['shelf']?.toString() ?? '',
    column: (json['column'] as num?)?.toInt() ?? 1,
    position: json['position']?.toString() ?? '',
    boxCode: json['boxCode']?.toString() ?? '',
    models: [
      for (final m in (json['models'] as List<dynamic>? ?? const []))
        m.toString(),
    ],
  );
}

class _GlassMatch {
  const _GlassMatch({
    required this.box,
    required this.matchedModels,
    required this.score,
  });
  final ScreenGuardBox box;
  final List<String> matchedModels;
  final int score;
}

const _glassShelves = [
  'Top Shelf',
  'Middle Shelf',
  'Bottom Shelf',
  'UV Curved Shelf',
];

String _expandGlassAliases(String input) {
  final lower = input.toLowerCase();
  final buf = StringBuffer(lower);
  const pairs = [
    ['samsung', 'sam'],
    ['sam', 'samsung'],
    ['iphone', 'ip'],
    ['ip', 'iphone'],
    ['vivo', 'vo'],
    ['vo', 'vivo'],
    ['oppo', 'op'],
    ['op', 'oppo'],
    ['oneplus', '1+'],
    ['1+', 'oneplus'],
    ['redmi', 'rm'],
    ['rm', 'redmi'],
    ['realme', 'r-me'],
    ['r-me', 'realme'],
  ];
  for (final p in pairs) {
    if (lower.contains(p[0])) {
      buf.write(' ');
      buf.write(lower.replaceAll(p[0], p[1]));
    }
  }
  return buf.toString();
}

class TemperedGlassPage extends StatefulWidget {
  const TemperedGlassPage({
    super.key,
    required this.canSell,
    required this.onAddGlassToBill,
  });

  final bool canSell;
  final void Function(String model, String boxLabel, {int pricePaise})
  onAddGlassToBill;

  @override
  State<TemperedGlassPage> createState() => _TemperedGlassPageState();
}

class _TemperedGlassPageState extends State<TemperedGlassPage> {
  final searchController = TextEditingController();
  List<ScreenGuardBox> boxes = const [];
  String query = '';
  String shelfFilter = 'All';
  bool loading = true;

  @override
  void initState() {
    super.initState();
    unawaited(_loadBoxes());
  }

  @override
  void dispose() {
    searchController.dispose();
    super.dispose();
  }

  Future<void> _loadBoxes() async {
    try {
      final raw = await rootBundle.loadString(
        'assets/screenGuardInventory.json',
      );
      final decoded = jsonDecode(raw) as List<dynamic>;
      if (!mounted) return;
      setState(() {
        boxes = [
          for (final item in decoded)
            ScreenGuardBox.fromJson(item as Map<String, dynamic>),
        ];
        loading = false;
      });
    } catch (_) {
      if (mounted) setState(() => loading = false);
    }
  }

  List<_GlassMatch> get matches {
    final q = query.trim().toLowerCase();
    if (q.isEmpty) return const [];
    final tokens = q.split(RegExp(r'\s+')).where((t) => t.isNotEmpty).toList();
    final results = <_GlassMatch>[];
    for (final box in boxes) {
      if (shelfFilter != 'All' && box.shelf != shelfFilter) continue;
      final boxHay = _expandGlassAliases(
        '${box.boxCode} ${box.shelf} col ${box.column} ${box.position}',
      );
      final matchedModels = box.models.where((m) {
        final mh = _expandGlassAliases(m);
        return tokens.every((t) => mh.contains(t) || boxHay.includes(t));
      }).toList();
      final boxMatches = tokens.every((t) => boxHay.contains(t));
      if (matchedModels.isNotEmpty || boxMatches) {
        final exact = box.models.any((m) => m.toLowerCase() == q);
        final starts = box.models.any((m) => m.toLowerCase().startsWith(q));
        results.add(
          _GlassMatch(
            box: box,
            matchedModels: matchedModels.isNotEmpty
                ? matchedModels
                : box.models.take(6).toList(),
            score: exact
                ? 100
                : starts
                ? 80
                : matchedModels.isNotEmpty
                ? 50
                : 25,
          ),
        );
      }
    }
    results.sort((a, b) => b.score.compareTo(a.score));
    return results.take(30).toList();
  }

  Future<void> _openBoxSheet(ScreenGuardBox box) async {
    HapticFeedback.selectionClick();
    await showModalBottomSheet<void>(
      context: context,
      showDragHandle: true,
      isScrollControlled: true,
      backgroundColor: _panel,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(6)),
      ),
      builder: (sheetContext) => SafeArea(
        child: DraggableScrollableSheet(
          expand: false,
          initialChildSize: 0.65,
          minChildSize: 0.4,
          maxChildSize: 0.9,
          builder: (context, scrollController) => Padding(
            padding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(
                  box.boxCode,
                  style: const TextStyle(
                    fontSize: 18,
                    fontWeight: FontWeight.w800,
                  ),
                ),
                const SizedBox(height: 4),
                Text(
                  '${box.shelf} · Col ${box.column} · ${box.position} (${box.models.length} models)',
                  style: const TextStyle(color: _gold, fontSize: 12),
                ),
                const SizedBox(height: 12),
                const Divider(height: 1, color: _border),
                const SizedBox(height: 10),
                Expanded(
                  child: SingleChildScrollView(
                    controller: scrollController,
                    child: Wrap(
                      spacing: 8,
                      runSpacing: 8,
                      children: [
                        for (final model in box.models)
                          ActionChip(
                            label: Text(model),
                            backgroundColor: _background,
                            side: const BorderSide(color: _border),
                            onPressed: widget.canSell
                                ? () {
                                    Navigator.pop(sheetContext);
                                    widget.onAddGlassToBill(
                                      model,
                                      '${box.shelf} Col ${box.column} (${box.position})',
                                      pricePaise:
                                          box.shelf == 'UV Curved Shelf'
                                          ? 35000
                                          : 10000,
                                    );
                                  }
                                : null,
                          ),
                      ],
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

  @override
  Widget build(BuildContext context) {
    if (loading) {
      return const Center(child: CircularProgressIndicator());
    }
    final hits = matches;
    final hitKeys = {for (final m in hits) m.box.keyId};
    final visibleShelves = shelfFilter == 'All'
        ? _glassShelves
        : [shelfFilter];

    return Column(
      children: [
        Expanded(
          child: ListView(
            keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 12),
            children: [
              if (query.trim().isNotEmpty) ...[
                Text(
                  '${hits.length} glass box match${hits.length == 1 ? '' : 'es'}',
                  style: const TextStyle(
                    color: _gold,
                    fontWeight: FontWeight.w800,
                    fontSize: 13,
                  ),
                ),
                const SizedBox(height: 8),
                if (hits.isEmpty)
                  const Padding(
                    padding: EdgeInsets.symmetric(vertical: 20),
                    child: Center(
                      child: Text(
                        'No tempered glass box matched. Try a shorter code.',
                        style: TextStyle(color: _muted),
                      ),
                    ),
                  ),
                for (final m in hits)
                  Container(
                    margin: const EdgeInsets.only(bottom: 10),
                    padding: const EdgeInsets.all(12),
                    decoration: BoxDecoration(
                      color: _panel,
                      borderRadius: BorderRadius.circular(6),
                      border: Border.all(color: _gold.withAlpha(140)),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          '${m.box.shelf} · Col ${m.box.column} · ${m.box.position}',
                          style: const TextStyle(
                            color: _gold,
                            fontSize: 11,
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          'Box: ${m.box.boxCode}',
                          style: const TextStyle(
                            fontSize: 15,
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          'Fits: ${m.matchedModels.take(6).join(', ')}',
                          style: const TextStyle(color: _muted, fontSize: 12),
                        ),
                        const SizedBox(height: 8),
                        Row(
                          children: [
                            if (widget.canSell)
                              FilledButton.icon(
                                onPressed: () => widget.onAddGlassToBill(
                                  m.matchedModels.first,
                                  '${m.box.shelf} Col ${m.box.column} (${m.box.position})',
                                  pricePaise:
                                      m.box.shelf == 'UV Curved Shelf'
                                      ? 35000
                                      : 10000,
                                ),
                                icon: const Icon(
                                  Icons.add_shopping_cart,
                                  size: 16,
                                ),
                                label: Text(
                                  m.box.shelf == 'UV Curved Shelf'
                                      ? 'Bill ₹350'
                                      : 'Bill ₹100',
                                ),
                              ),
                            const Spacer(),
                            OutlinedButton(
                              onPressed: () => _openBoxSheet(m.box),
                              child: Text('All ${m.box.models.length}'),
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),
                const SizedBox(height: 8),
              ],
              Text(
                'Tempered Glass Shelves (${boxes.length} Boxes)',
                style: const TextStyle(
                  fontSize: 16,
                  fontWeight: FontWeight.w800,
                ),
              ),
              const SizedBox(height: 8),
              for (final shelfName in visibleShelves) ...[
                Padding(
                  padding: const EdgeInsets.only(top: 8, bottom: 6),
                  child: Text(
                    shelfName.toUpperCase(),
                    style: const TextStyle(
                      color: _gold,
                      fontSize: 12,
                      fontWeight: FontWeight.w800,
                      letterSpacing: 0.8,
                    ),
                  ),
                ),
                GridView.count(
                  crossAxisCount: 2,
                  mainAxisSpacing: 8,
                  crossAxisSpacing: 8,
                  childAspectRatio: 1.75,
                  shrinkWrap: true,
                  physics: const NeverScrollableScrollPhysics(),
                  children: [
                    for (final box in boxes.where((b) => b.shelf == shelfName))
                      InkWell(
                        onTap: () => _openBoxSheet(box),
                        borderRadius: BorderRadius.circular(6),
                        child: Container(
                          padding: const EdgeInsets.all(8),
                          decoration: BoxDecoration(
                            color: hitKeys.contains(box.keyId)
                                ? const Color(0xff29220d)
                                : _panel,
                            borderRadius: BorderRadius.circular(6),
                            border: Border.all(
                              color: hitKeys.contains(box.keyId)
                                  ? _gold
                                  : _border,
                              width: hitKeys.contains(box.keyId) ? 2 : 1,
                            ),
                          ),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              Text(
                                'Col ${box.column} · ${box.position}',
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(
                                  color: _gold,
                                  fontSize: 10,
                                  fontWeight: FontWeight.w800,
                                ),
                              ),
                              Text(
                                box.boxCode,
                                maxLines: 2,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(
                                  fontSize: 12,
                                  fontWeight: FontWeight.w700,
                                ),
                              ),
                              Text(
                                '${box.models.length} models',
                                style: const TextStyle(
                                  color: _muted,
                                  fontSize: 10,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                  ],
                ),
              ],
            ],
          ),
        ),
        // Bottom thumb-zone: shelf chips + glass search bar
        Container(
          padding: const EdgeInsets.fromLTRB(12, 8, 12, 8),
          decoration: const BoxDecoration(
            color: _panel,
            border: Border(top: BorderSide(color: _border)),
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              SizedBox(
                height: 36,
                child: ListView(
                  scrollDirection: Axis.horizontal,
                  children: [
                    for (final s in ['All', ..._glassShelves])
                      Padding(
                        padding: const EdgeInsets.only(right: 6),
                        child: ChoiceChip(
                          label: Text(s),
                          selected: shelfFilter == s,
                          onSelected: (_) => setState(() => shelfFilter = s),
                        ),
                      ),
                  ],
                ),
              ),
              const SizedBox(height: 8),
              TextField(
                controller: searchController,
                onChanged: (v) => setState(() => query = v),
                decoration: InputDecoration(
                  hintText: 'Search tempered glass (S24, iPhone 16, A15...)',
                  prefixIcon: const Icon(Icons.shield_outlined, color: _gold),
                  suffixIcon: query.isNotEmpty
                      ? IconButton(
                          icon: const Icon(Icons.close),
                          onPressed: () {
                            searchController.clear();
                            setState(() => query = '');
                          },
                        )
                      : null,
                  isDense: true,
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }
}

extension on String {
  bool includes(String other) => contains(other);
}
