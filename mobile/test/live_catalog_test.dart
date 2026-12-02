import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:jamal_mobitech_mobile/main.dart';

void main() {
  testWidgets('live users see the POS interface and read-only dues', (
    tester,
  ) async {
    final api = LiveCatalogApi(
      MockClient((request) async {
        expect(request.method, 'GET');
        if (request.url.path == '/api/products') {
          return http.Response(
            jsonEncode({
              'products': [
                {
                  'name': 'Live Cable',
                  'code': 'LC1',
                  'category': 'Cables',
                  'stock': 3,
                  'noWarrantyPrice': 95,
                  'warrantyPrice': 120,
                },
              ],
            }),
            200,
          );
        }
        expect(request.url.path, '/api/dues');
        expect(request.url.queryParameters['includeExpenses'], 'false');
        return http.Response(
          jsonEncode({
            'customerDues': [
              {
                'customerName': 'Test Customer',
                'itemName': 'Live Cable',
                'sellPrice': 40,
                'status': 'pending',
                'dueDate': '2026-12-01T00:00:00Z',
              },
            ],
          }),
          200,
        );
      }),
      Uri.parse('https://pos.example/mobile/'),
    );
    addTearDown(api.close);
    await tester.pumpWidget(
      MaterialApp(
        home: LiveCatalogPage(
          api: api,
          user: (name: 'Staff', role: 'executive'),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Billing Counter'), findsOneWidget);
    expect(find.text('Live Cable'), findsOneWidget);
    expect(
      tester
          .widget<OutlinedButton>(find.widgetWithText(OutlinedButton, 'Custom'))
          .onPressed,
      isNull,
    );
    await tester.tap(find.text('Due'));
    await tester.pumpAndSettle();
    expect(find.text('Test Customer'), findsOneWidget);
    expect(find.text('Confirm Paid'), findsNothing);
    expect(find.text('Stock'), findsNothing);
    await tester.pumpWidget(const SizedBox.shrink());
  });

  test('live catalog uses same-origin routes and server pricing', () async {
    final client = MockClient((request) async {
      expect(request.url.origin, 'https://pos.example');
      return switch (request.url.path) {
        '/api/auth/login' => http.Response(
          jsonEncode({
            'user': {'displayName': 'Counter Staff', 'role': 'executive'},
          }),
          200,
          headers: {
            'set-cookie': 'jm_pos_session=test-session; HttpOnly; Secure',
          },
        ),
        '/api/products' => http.Response(
          jsonEncode({
            'products': [
              {
                'name': 'Cable',
                'code': 'CBL',
                'category': 'Cables',
                'stock': 3,
                'noWarrantyPrice': 95.50,
                'warrantyPrice': 120,
              },
            ],
          }),
          200,
        ),
        '/api/bills' => () {
          expect(request.method, 'POST');
          if (!kIsWeb) {
            expect(request.headers['cookie'], 'jm_pos_session=test-session');
          }
          final payload = jsonDecode(request.body) as Map<String, dynamic>;
          expect(payload['clientRequestId'], 'checkout-test');
          expect(payload['amountReceived'], 75);
          expect(payload['expectedTotal'], 150);
          expect(payload['items'], [
            {
              'customName': 'Repair',
              'unitBuy': null,
              'unitSell': 150,
              'quantity': 1,
              'warranty': false,
            },
          ]);
          return http.Response(
            '{"bill":{"billNo":1001,"amountReceived":75,"totalSale":150}}',
            201,
          );
        }(),
        '/api/auth/logout' => http.Response('{"ok":true}', 200),
        _ => throw StateError(request.url.path),
      };
    });
    final api = LiveCatalogApi(
      client,
      Uri.parse('https://pos.example/mobile/index.html'),
    );
    addTearDown(api.close);
    expect(await api.signIn('counter', 'sample'), (
      name: 'Counter Staff',
      role: 'executive',
    ));
    final product = (await api.products()).single;
    expect(product.stock, 3);
    expect(product.price(Rate.noWarranty), 9550);
    final receipt = await api.registerBill(
      [const SaleLine.custom('Repair', Rate.noWarranty, 15000, 1, null)],
      requestId: 'checkout-test',
      customer: 'Test Customer',
      phone: '',
      payment: 'Cash',
      paid: 7500,
      total: 15000,
    );
    expect(receipt.number, 1001);
    expect(receipt.total - receipt.paid, 7500);
    await api.signOut();
  });

  test('expired sessions are reported to the catalog screen', () async {
    final api = LiveCatalogApi(
      MockClient((_) async => http.Response('{}', 401)),
      Uri.parse('https://pos.example/mobile/'),
    );
    addTearDown(api.close);
    await expectLater(
      api.products(),
      throwsA(
        isA<PosApiException>().having(
          (error) => error.message,
          'message',
          contains('session expired'),
        ),
      ),
    );
  });
}
