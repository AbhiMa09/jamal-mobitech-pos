import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:jamal_mobitech_mobile/main.dart';

Future<void> signIn(
  WidgetTester tester,
  String username, [
  String password = 'demo1234',
]) async {
  await tester.enterText(find.widgetWithText(TextField, 'Username'), username);
  await tester.enterText(find.widgetWithText(TextField, 'Password'), password);
  await tester.tap(find.text('Sign In'));
  await tester.pumpAndSettle();
  await tester.tap(find.byTooltip('Dismiss status'));
  await tester.pumpAndSettle();
}

void main() {
  testWidgets('the signed-in banner clears after five seconds', (tester) async {
    await tester.pumpWidget(const MobitechApp());
    await tester.enterText(find.widgetWithText(TextField, 'Username'), 'admin');
    await tester.enterText(
      find.widgetWithText(TextField, 'Password'),
      'demo1234',
    );
    await tester.tap(find.text('Sign In'));
    await tester.pump();
    await tester.pump(const Duration(seconds: 4));
    expect(find.text('Signed in as Admin.'), findsOneWidget);
    final headerBottom = tester.getBottomLeft(find.byType(AppBar)).dy;
    await tester.pump(const Duration(seconds: 1));
    expect(find.text('Signed in as Admin.'), findsNothing);
    expect(tester.getBottomLeft(find.byType(AppBar)).dy, headerBottom);
  });

  testWidgets('settings keeps the selected tab visible on a narrow phone', (
    tester,
  ) async {
    await tester.binding.setSurfaceSize(const Size(340, 760));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    await tester.pumpWidget(const MobitechApp());
    await signIn(tester, 'admin');
    await tester.tap(find.byKey(const ValueKey('nav-More')));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Staff & App Settings'));
    await tester.pumpAndSettle();
    final selected = tester.widget<Material>(
      find.byKey(const ValueKey('nav-More')),
    );
    expect(selected.color, const Color(0xffffc20e));
    expect(find.text('0/40'), findsNothing);
    expect(find.text('0/60'), findsNothing);
    expect(find.text('0/100'), findsNothing);
    await tester.scrollUntilVisible(
      find.text('Accounts (2)'),
      200,
      scrollable: find
          .descendant(
            of: find.byType(ListView),
            matching: find.byType(Scrollable),
          )
          .first,
    );
    expect(find.text('Accounts (2)'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('new staff can sign in and receive their assigned role', (
    tester,
  ) async {
    await tester.binding.setSurfaceSize(const Size(390, 1000));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    await tester.pumpWidget(const MobitechApp());
    await tester.enterText(find.widgetWithText(TextField, 'Username'), 'admin');
    await tester.enterText(find.widgetWithText(TextField, 'Password'), 'wrong');
    await tester.tap(find.text('Sign In'));
    await tester.pumpAndSettle();
    expect(find.textContaining('Invalid username or password'), findsOneWidget);
    await signIn(tester, 'admin');
    await tester.tap(find.byKey(const ValueKey('nav-More')));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Staff & App Settings'));
    await tester.pumpAndSettle();
    for (final (label, value) in [
      ('Username', 'rahul'),
      ('Display Name', 'Rahul Counter'),
      ('Password', 'sample123'),
    ]) {
      final field = find.widgetWithText(TextFormField, label);
      await tester.ensureVisible(field);
      await tester.enterText(field, value);
    }
    final add = find.text('Add Staff');
    await tester.ensureVisible(add);
    await tester.tap(add);
    await tester.pumpAndSettle();
    await tester.tap(find.byTooltip('Logout'));
    await tester.pumpAndSettle();
    expect(find.text('Signed out.'), findsOneWidget);
    await tester.enterText(find.widgetWithText(TextField, 'Username'), 'rahul');
    await tester.enterText(
      find.widgetWithText(TextField, 'Password'),
      'sample123',
    );
    await tester.tap(find.text('Sign In'));
    await tester.pumpAndSettle();
    expect(find.text('Signed in as Rahul Counter.'), findsOneWidget);
    expect(find.text('Due'), findsOneWidget);
    expect(find.text('Settings'), findsNothing);
  });

  testWidgets('admin stock additions appear in due suggestions and billing', (
    tester,
  ) async {
    await tester.binding.setSurfaceSize(const Size(390, 900));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    await tester.pumpWidget(const MobitechApp());
    await signIn(tester, 'admin');
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const ValueKey('nav-More')));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Business Stats'));
    await tester.pumpAndSettle();
    expect(find.text('Daily Sales Calendar'), findsOneWidget);
    await tester.tap(find.text('Stock'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Add New Product'));
    await tester.pumpAndSettle();
    for (final (label, value) in [
      ('Product name', 'Braided Demo Cable'),
      ('Short code', 'BRD55'),
      ('Category', 'Cables'),
      ('Buying price (₹)', '55'),
    ]) {
      await tester.enterText(find.widgetWithText(TextFormField, label), value);
    }
    await tester.tap(find.text('Save'));
    await tester.pumpAndSettle();
    expect(find.text('Braided Demo Cable'), findsOneWidget);
    await tester.tap(find.text('Billing'));
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField), 'BRD55');
    await tester.pumpAndSettle();
    expect(find.text('Braided Demo Cable'), findsOneWidget);
    await tester.tap(find.byKey(const ValueKey('nav-More')));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Customer Dues'));
    await tester.pumpAndSettle();
    final newDue = find.text('New Customer Due');
    await tester.scrollUntilVisible(newDue, 150);
    await tester.tap(newDue);
    await tester.pumpAndSettle();
    await tester.enterText(
      find.widgetWithText(TextFormField, 'Product / item'),
      'braid',
    );
    await tester.pumpAndSettle();
    final suggestion = find.text('Braided Demo Cable');
    expect(suggestion, findsOneWidget);
    await tester.tap(suggestion);
    await tester.pumpAndSettle();
    expect(
      find.widgetWithText(TextFormField, 'Braided Demo Cable'),
      findsOneWidget,
    );
  });

  testWidgets('executive creates and settles a due, admin can delete it', (
    tester,
  ) async {
    await tester.binding.setSurfaceSize(const Size(390, 900));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    await tester.pumpWidget(const MobitechApp());
    await signIn(tester, 'executive');
    await tester.pumpAndSettle();
    await tester.tap(find.text('Due'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('New Customer Due'));
    await tester.pumpAndSettle();
    for (final (field, value) in [
      ('Customer name', 'Demo customer'),
      ('Product / item', 'Speaker'),
      ('Due amount (₹)', '300'),
    ]) {
      await tester.enterText(find.widgetWithText(TextFormField, field), value);
    }
    await tester.tap(find.text('Save due'));
    await tester.pumpAndSettle();
    expect(find.text('Pending Customer Dues (1)'), findsOneWidget);
    expect(find.text('Delete'), findsNothing);
    await tester.tap(find.text('Confirm Paid'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('UPI'));
    await tester.pumpAndSettle();
    expect(find.text('Total paid · ₹300'), findsOneWidget);
    await tester.pageBack();
    await tester.pumpAndSettle();
    expect(find.text('Paid · Bill #1001'), findsOneWidget);
    expect(find.text('Confirm Paid'), findsNothing);
    await tester.tap(find.byTooltip('Logout'));
    await tester.pumpAndSettle();
    expect(find.text('Signed out.'), findsOneWidget);
    await signIn(tester, 'admin');
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const ValueKey('nav-More')));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Customer Dues'));
    await tester.pumpAndSettle();
    await tester.drag(find.byType(ListView), const Offset(0, -500));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Delete'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Delete due'));
    await tester.pumpAndSettle();
    expect(find.text('No customer dues yet.'), findsOneWidget);
  });

  testWidgets('bargained inventory bill counts stock at the agreed rate', (
    tester,
  ) async {
    await tester.binding.setSurfaceSize(const Size(390, 900));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    await tester.pumpWidget(const MobitechApp());
    await signIn(tester, 'executive');
    await tester.pumpAndSettle();
    await tester.tap(find.text('Custom'));
    await tester.pumpAndSettle();
    await tester.enterText(
      find.widgetWithText(TextFormField, 'Item / Service Name'),
      'wire',
    );
    await tester.pumpAndSettle();
    await tester.tap(
      find.descendant(
        of: find.byType(AlertDialog),
        matching: find.text('Wired earphones'),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Linked to EP55 · 6 available'), findsOneWidget);
    await tester.enterText(
      find.widgetWithText(TextFormField, 'Sell Price (₹)'),
      '95',
    );
    await tester.tap(find.text('Add to Cart'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('View Bill →'));
    await tester.pumpAndSettle();
    final register = find.text('Register demo bill · ₹95');
    await tester.ensureVisible(register);
    await tester.tap(register);
    await tester.pumpAndSettle();
    expect(find.text('Total paid · ₹95'), findsOneWidget);
    await tester.tap(find.text('Done'));
    await tester.pumpAndSettle();
    expect(find.text('EP55 · 5 avail'), findsOneWidget);
    expect(find.text('+ ₹110'), findsOneWidget);
  });

  testWidgets('standalone repair reaches checkout with customer details', (
    tester,
  ) async {
    await tester.binding.setSurfaceSize(const Size(390, 900));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    await tester.pumpWidget(const MobitechApp());
    await signIn(tester, 'executive');
    await tester.pumpAndSettle();
    await tester.tap(find.text('Custom'));
    await tester.pumpAndSettle();
    expect(find.text('Add Custom Item to Bill'), findsOneWidget);
    Future<void> enter(String label, String value) async {
      final field = find.widgetWithText(TextFormField, label);
      await tester.ensureVisible(field);
      await tester.enterText(field, value);
      await tester.pumpAndSettle();
    }

    await enter('Item / Service Name', 'Screen repair');
    await enter('Sell Price (₹)', '150');
    await enter('Qty', '2');
    await enter('Customer Name (Optional)', 'Demo Customer');
    await tester.tap(find.text('Register Bill Now'));
    await tester.pumpAndSettle();
    expect(find.text('Screen repair'), findsOneWidget);
    expect(find.text('Demo Customer'), findsOneWidget);
    final register = find.text('Register demo bill · ₹300');
    await tester.ensureVisible(register);
    await tester.tap(register);
    await tester.pumpAndSettle();
    expect(find.text('Total paid · ₹300'), findsOneWidget);
  });

  testWidgets('custom price and half payment show the exact balance', (
    tester,
  ) async {
    await tester.pumpWidget(const MobitechApp());
    await signIn(tester, 'executive');
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField), 'EP55');
    await tester.pumpAndSettle();
    await tester.tap(find.byIcon(Icons.tune).first);
    await tester.pumpAndSettle();
    await tester.enterText(
      find.widgetWithText(TextField, 'Price per item (₹)'),
      '100.50',
    );
    await tester.pumpAndSettle();
    await tester.tap(find.text('Add item'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('View Bill →'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Pay half'));
    await tester.pumpAndSettle();
    expect(find.text('Received · ₹50.25'), findsOneWidget);
    expect(find.text('Balance due · ₹50.25'), findsOneWidget);
    await tester.ensureVisible(find.text('Partial payment'));
    await tester.tap(find.text('Partial payment'));
    await tester.pumpAndSettle();
    final amount = find.widgetWithText(TextField, 'Amount received (₹)');
    await tester.ensureVisible(amount);
    await tester.enterText(amount, '50.25');
    await tester.pumpAndSettle();
    final register = find.text('Register demo bill · ₹100.50');
    await tester.ensureVisible(register);
    await tester.tap(register);
    await tester.pumpAndSettle();
    expect(find.text('Bill total · ₹100.50'), findsOneWidget);
    expect(find.text('Total paid · ₹50.25'), findsOneWidget);
    expect(find.text('Balance due · ₹50.25'), findsOneWidget);
    await tester.pageBack();
    await tester.pumpAndSettle();
    await tester.tap(find.text('Due'));
    await tester.pumpAndSettle();
    expect(find.text('Pending Customer Dues (1)'), findsOneWidget);
    expect(find.text('Balance for bill #1001'), findsOneWidget);
  });

  test('₹55 buying price gives the three executive rates', () {
    final earphones = products.first;
    expect(Rate.values.map(earphones.price), [11000, 16500, 5500]);
  });

  test('isNewerAppVersion compares semantic versions accurately', () {
    expect(isNewerAppVersion('v1.2.0', '1.1.0'), isTrue);
    expect(isNewerAppVersion('1.1.1', '1.1.0'), isTrue);
    expect(isNewerAppVersion('v1.1.0', '1.1.0'), isFalse);
    expect(isNewerAppVersion('v1.0.9', '1.1.0'), isFalse);
  });

  testWidgets('cover locator finds L2-R1 Note 12 Pro and adds to bill', (
    tester,
  ) async {
    await tester.binding.setSurfaceSize(const Size(390, 900));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    await tester.pumpWidget(const MobitechApp());
    await signIn(tester, 'executive');
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const ValueKey('nav-Covers')));
    await tester.pump();
    await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 100)));
    await tester.pumpAndSettle();
    expect(find.text('Shop Rack Wall (30 Blocks)'), findsOneWidget);
    await tester.enterText(find.byType(TextField), 'Note 12 Pro');
    await tester.pumpAndSettle();
    expect(find.text('Line 2 • Rack 1 (L2-R1)'), findsOneWidget);
    expect(find.text('Qty: 2'), findsOneWidget);
    await tester.tap(find.text('Sell & Bill ₹120 (-1)').first);
    await tester.pumpAndSettle();
    expect(find.text('1 item • ₹120'), findsOneWidget);
    expect(find.text('View Bill →'), findsOneWidget);
  });

  testWidgets('executive can register a demo sale with phone only', (
    tester,
  ) async {
    await tester.pumpWidget(const MobitechApp());
    await signIn(tester, 'executive');
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField), 'EP55');
    await tester.pumpAndSettle();
    expect(find.text('USB-C cable'), findsNothing);
    await tester.tap(find.text('+ ₹165 (W)'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('View Bill →'));
    await tester.pumpAndSettle();
    await tester.enterText(
      find.widgetWithText(TextField, 'Phone number (optional)'),
      '5550100',
    );
    await tester.ensureVisible(find.text('Register demo bill · ₹165'));
    await tester.tap(find.text('Register demo bill · ₹165'));
    await tester.pumpAndSettle();
    expect(find.text('5550100'), findsOneWidget);
    expect(find.text('Total paid · ₹165'), findsOneWidget);
  });
}
