import 'package:flutter_test/flutter_test.dart';
import 'package:ops/logic/format.dart';

void main() {
  test('STA', () {
    expect(fmtSta(25), '0+025');
    expect(parseSta('1+250'), 1250);
  });
  test('koordinat dari link Google Maps', () {
    final c = parseCoords('https://www.google.com/maps/@-7.7156,110.3555,17z');
    expect(c?.lat, -7.7156);
  });
}
