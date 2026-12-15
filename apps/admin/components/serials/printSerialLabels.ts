interface LabelTarget {
  serial_number: number;
  unit_barcode: string | null;
}

/** 고른 시리얼의 바코드 라벨을 새 창에 띄워 인쇄한다. 바코드가 없는 것은 이름만 나온다. */
export function printSerialLabels(productName: string, targets: LabelTarget[]) {
  if (targets.length === 0) return;
  const printWindow = window.open('', '_blank');
  if (!printWindow) return;

  const labels = targets.map((s) => `
    <div style="display:inline-block;text-align:center;padding:8px 12px;border:1px dashed #ccc;margin:4px;page-break-inside:avoid;">
      <p style="margin:0 0 4px;font-size:11px;color:#666;">${productName}</p>
      <svg id="bc-${s.serial_number}"></svg>
    </div>`).join('');

  const draw = targets
    .filter((s) => s.unit_barcode)
    .map((s) => `JsBarcode("#bc-${s.serial_number}", "${s.unit_barcode}", { format: "CODE128", width: 1.5, height: 50, displayValue: true, fontSize: 11, margin: 4 });`)
    .join('\n');

  printWindow.document.write(`
    <html><head><title>${productName} 개별 바코드</title>
    <script src="https://cdn.jsdelivr.net/npm/jsbarcode@3/dist/JsBarcode.all.min.js"><\/script>
    </head>
    <body style="margin:0;padding:16px;font-family:sans-serif;">
      <div style="display:flex;flex-wrap:wrap;">${labels}</div>
      <script>
        window.onload = function() {
          ${draw}
          setTimeout(function() { window.print(); window.close(); }, 300);
        };
      <\/script>
    </body></html>
  `);
  printWindow.document.close();
}
