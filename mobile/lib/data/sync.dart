// Pengiriman antrean. Dipakai saat aplikasi terbuka (Store.flush) dan oleh
// tugas latar belakang Android (services/background.dart) saat aplikasi ditutup.
import 'package:flutter/foundation.dart';

import 'local_db.dart';
import 'remote.dart';

class FlushResult {
  int sent = 0;
  bool networkDown = false;
}

Future<FlushResult> flushOutbox(LocalDb db, Remote remote, String ns, {Future<void> Function()? onChange}) async {
  final res = FlushResult();
  for (var round = 0; round < 3; round++) {
    final ops = (await db.ops(ns)).where((o) => !o.failed).toList();
    if (ops.isEmpty) break;
    var stop = false;
    for (final op in ops) {
      try {
        await remote.exec(op);
        await db.delOp(op);
        res.sent++;
      } catch (e) {
        if (isNetworkError(e)) {
          res.networkDown = true;
          stop = true;
          break;
        }
        debugPrint('Gagal kirim ${op.type}: $e');
        op.failed = true;
        op.error = errMsg(e);
        await db.putOp(op);
      }
      if (onChange != null) await onChange();
    }
    if (stop) break;
  }
  if (onChange != null) await onChange();
  return res;
}
