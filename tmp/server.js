

/** ===== كرت الجرد (صفحة /rf) ===== */
/** حفظ الجرد: الكمية (عمود I) + الرف (عمود O) اختياري، وتسجيل حالة/تاريخ الجرد (R/S) والكمية قبل الجرد (T) أول مرة. */
function saveCountCard(req) {
  req = req || {};
  const hasQty = req.qty !== undefined && req.qty !== null && String(req.qty) !== "";
  let qty = null;
  if (hasQty) {
    qty = Number(req.qty);
    if (!Number.isInteger(qty) || qty < 0 || qty > 1000000) throw new Error("الكمية غير صحيحة");
  }
  let shelf = null;
  if (req.shelf !== undefined && req.shelf !== null && String(req.shelf).trim() !== "") {
    shelf = productText_(req.shelf).toUpperCase().replace(/\s+/g, " ").trim();
    if (!shelf || shelf.length > MAX_SHELF_LENGTH) throw new Error("رقم الرف غير صحيح");
  }
  if (!hasQty && shelf === null) throw new Error("ما في إشي للحفظ");
  return mutateProduct_(req.code, function (sheet, p) {
    const row = p.sheetRow, out = { success: true, code: p.code };
    if (hasQty) {
      const stockCell = sheet.getRange(row, STOCK_COLUMN);
      const old = stockCell.getValue();
      stockCell.setValue(qty);
      const before = sheet.getRange(row, 20);
      if (String(before.getValue()) === "") before.setValue(old === "" ? 0 : old);
      sheet.getRange(row, 18).setValue("تم");
      sheet.getRange(row, 19).setValue(new Date());
      out.stock = qty;
    }
    if (shelf !== null) {
      const c = sheet.getRange(row, SHELF_COLUMN);
      c.clearDataValidations();
      c.setValue(shelf);
      out.shelf = shelf;
    }
    return out;
  });
}

/** ربط باركود بمنتج (عمود G) مع منع تكرار نفس الباركود على منتج ثاني. */
function linkProductBarcode(productCode, barcode) {
  const bc = productText_(barcode).replace(/\s+/g, "");
  if (!/^\d{8,14}$/.test(bc)) throw new Error("الباركود لازم يكون أرقام (8-14 رقم)");
  const norm = function (x) { return String(x === null || x === undefined ? "" : x).replace(/\D/g, "").replace(/^0+/, ""); };
  return mutateProduct_(productCode, function (sheet, p) {
    const last = sheet.getLastRow();
    const vals = sheet.getRange(2, 1, last - 1, 7).getValues();
    for (let i = 0; i < vals.length; i++) {
      if (i + 2 !== p.sheetRow && norm(vals[i][6]) && norm(vals[i][6]) === norm(bc)) {
        throw new Error("هاد الباركود مربوط بمنتج ثاني: " + productText_(vals[i][0]) + " (صف " + (i + 2) + ")");
      }
    }
    const cell = sheet.getRange(p.sheetRow, 7);
    cell.setNumberFormat("@");
    cell.setValue(bc);
    return { success: true, code: p.code, barcode: bc };
  });
}
