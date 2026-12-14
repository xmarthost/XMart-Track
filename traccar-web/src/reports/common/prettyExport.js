import { saveAs } from 'file-saver';
import regularFont from '@expo-google-fonts/roboto/400Regular/Roboto_400Regular.ttf?url';
import boldFont from '@expo-google-fonts/roboto/700Bold/Roboto_700Bold.ttf?url';
import logoUrl from '../../resources/images/xmart-icon.png';

// XMart: report files (Excel and PDF) with the XMart look: a title band, the vehicle and the period,
// a short summary, a striped table with clickable Google Maps links and a total line.
//
// report = {
//   title: 'Trip report', fileName: 'trips', period: 'text', generated: 'text',
//   sections: [{
//     name: 'vehicle name',
//     summary: [['Trips', '12'], ...],
//     columns: [{ header, kind: 'text' | 'number' | 'time' | 'address' }],
//     rows: [[cell, ...]],   // cell: text, or { text, link }
//     total: [cell, ...],    // optional, same columns
//   }],
// }

const BRAND = [0, 112, 128];
const BRAND_DARK = [0, 84, 96];
const STRIPE = [240, 248, 249];
const LINE = [214, 226, 232];
const LINK = [37, 99, 235];
const MUTED = [100, 116, 139];

const hex = ([r, g, b]) =>
  `FF${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`.toUpperCase();
const textOf = (cell) => (cell && typeof cell === 'object' ? cell.text : cell) ?? '';
const linkOf = (cell) => (cell && typeof cell === 'object' ? cell.link : null);
const sheetName = (name, used) => {
  let base =
    String(name || 'Report')
      .replace(/[*?:\\/[\]]/g, ' ')
      .slice(0, 28)
      .trim() || 'Report';
  let result = base;
  for (let i = 2; used.has(result.toLowerCase()); i += 1) result = `${base.slice(0, 25)} ${i}`;
  used.add(result.toLowerCase());
  return result;
};

const fetchBytes = async (url) => new Uint8Array(await (await fetch(url)).arrayBuffer());

const widthOf = (kind) => ({ address: 46, time: 19, number: 13 })[kind] || 16;

const exportExcel = async (report) => {
  const { default: ExcelJS } = await import('exceljs');
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'XMart Track';
  workbook.created = new Date();
  const thin = { style: 'thin', color: { argb: hex(LINE) } };
  const border = { top: thin, left: thin, bottom: thin, right: thin };
  const used = new Set();

  let logoId = null;
  try {
    logoId = workbook.addImage({ buffer: await fetchBytes(logoUrl), extension: 'png' });
  } catch {
    // the file is fine without the logo
  }

  report.sections.forEach((section) => {
    const ws = workbook.addWorksheet(sheetName(section.name, used), {
      pageSetup: {
        orientation: 'landscape',
        fitToPage: true,
        fitToWidth: 1,
        fitToHeight: 0,
        paperSize: 9,
      },
      views: [{ showGridLines: false }],
    });
    const columns = [{ header: '#', kind: 'number' }, ...section.columns];
    const count = columns.length;
    columns.forEach((c, i) => {
      ws.getColumn(i + 1).width = i === 0 ? 6 : widthOf(c.kind);
    });

    // title band
    const title = ws.addRow(['', `XMart Track  ·  ${report.title}`]);
    ws.mergeCells(1, 2, 1, count);
    title.height = 34;
    for (let i = 1; i <= count; i += 1) {
      const cell = title.getCell(i);
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: hex(BRAND) } };
    }
    title.getCell(2).font = { bold: true, size: 16, color: { argb: 'FFFFFFFF' } };
    title.getCell(2).alignment = { vertical: 'middle' };
    if (logoId != null) {
      ws.addImage(logoId, { tl: { col: 0.15, row: 0.12 }, ext: { width: 34, height: 34 } });
    }

    const info = ws.addRow(['', section.name]);
    ws.mergeCells(2, 2, 2, count);
    info.height = 22;
    info.getCell(2).font = { bold: true, size: 13, color: { argb: hex(BRAND_DARK) } };
    info.getCell(2).alignment = { vertical: 'middle' };
    const period = ws.addRow(['', `Period: ${report.period}     Generated: ${report.generated}`]);
    ws.mergeCells(3, 2, 3, count);
    period.getCell(2).font = { size: 10, color: { argb: hex(MUTED) } };
    ws.addRow([]);

    // summary: labels and values in pairs of columns
    if (section.summary?.length) {
      const labels = ws.addRow([]);
      const values = ws.addRow([]);
      // two columns per figure when the table is wide enough, else one
      const span = count - 1 >= section.summary.length * 2 ? 2 : 1;
      section.summary.forEach(([label, value], i) => {
        const col = 2 + i * span;
        if (col + span - 1 > count) return;
        if (span > 1) {
          ws.mergeCells(labels.number, col, labels.number, col + 1);
          ws.mergeCells(values.number, col, values.number, col + 1);
        }
        const l = labels.getCell(col);
        const v = values.getCell(col);
        l.value = label.toUpperCase();
        v.value = value;
        l.font = { bold: true, size: 9, color: { argb: hex(MUTED) } };
        v.font = { bold: true, size: 14, color: { argb: hex(BRAND_DARK) } };
        [l, v].forEach((c) => {
          c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: hex(STRIPE) } };
          c.alignment = { horizontal: 'center', vertical: 'middle' };
        });
      });
      values.height = 24;
      ws.addRow([]);
    }

    // table
    const head = ws.addRow(columns.map((c) => c.header));
    head.height = 26;
    head.eachCell((cell) => {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: hex(BRAND) } };
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
      cell.border = border;
    });
    const headRow = head.number;
    ws.views = [{ state: 'frozen', ySplit: headRow, showGridLines: false }];

    section.rows.forEach((cells, index) => {
      const row = ws.addRow([index + 1, ...cells.map(textOf)]);
      // room for wrapped addresses (Excel does not grow the row by itself for linked text)
      const lines = Math.max(
        1,
        ...cells.map((c, i) =>
          section.columns[i].kind === 'address'
            ? Math.ceil(String(textOf(c)).length / (widthOf('address') * 1.05))
            : 1,
        ),
      );
      row.height = Math.max(18, lines * 15 + 3);
      row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
        const column = columns[colNumber - 1];
        const source = colNumber > 1 ? cells[colNumber - 2] : null;
        const link = linkOf(source);
        cell.border = border;
        cell.alignment = {
          vertical: 'top',
          wrapText: column.kind === 'address',
          horizontal: colNumber === 1 ? 'center' : column.kind === 'number' ? 'right' : 'left',
        };
        if (index % 2 === 1) {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: hex(STRIPE) } };
        }
        if (link) {
          cell.value = {
            text: String(textOf(source)),
            hyperlink: link,
            tooltip: 'Open in Google Maps',
          };
          cell.font = { color: { argb: hex(LINK) }, underline: true };
        }
      });
    });

    if (section.total) {
      const total = ws.addRow(['', ...section.total.map(textOf)]);
      total.getCell(2).value = section.total[0] || 'Total';
      total.eachCell({ includeEmpty: true }, (cell, colNumber) => {
        cell.font = { bold: true, color: { argb: hex(BRAND_DARK) } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE0F2F1' } };
        cell.border = { ...border, top: { style: 'medium', color: { argb: hex(BRAND) } } };
        cell.alignment = {
          horizontal: columns[colNumber - 1]?.kind === 'number' ? 'right' : 'left',
        };
      });
    }
    if (section.rows.length) {
      ws.autoFilter = { from: { row: headRow, column: 1 }, to: { row: headRow, column: count } };
    }
    ws.headerFooter.oddFooter = '&LXMart Track&RPage &P of &N';
  });

  const blob = new Blob([await workbook.xlsx.writeBuffer()], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  saveAs(blob, `${report.fileName}.xlsx`);
};

const exportPdf = async (report) => {
  const [{ jsPDF }, { autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ]);
  const pdf = new jsPDF({ compress: true, orientation: 'landscape', unit: 'pt', format: 'a4' });
  await Promise.all(
    [
      [regularFont, 'normal'],
      [boldFont, 'bold'],
    ].map(async ([url, style]) => {
      const bytes = await fetchBytes(url);
      const name = `Roboto-${style}.ttf`;
      pdf.addFileToVFS(name, Array.from(bytes, (byte) => String.fromCharCode(byte)).join(''));
      pdf.addFont(name, 'Roboto', style);
    }),
  );
  let logo = null;
  try {
    logo = await fetchBytes(logoUrl);
  } catch {
    // without the logo
  }

  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 32;

  const band = () => {
    pdf.setFillColor(...BRAND);
    pdf.rect(0, 0, pageWidth, 52, 'F');
    if (logo) pdf.addImage(logo, 'PNG', margin, 10, 32, 32);
    pdf.setFont('Roboto', 'bold');
    pdf.setFontSize(17);
    pdf.setTextColor(255, 255, 255);
    pdf.text('XMart Track', margin + (logo ? 42 : 0), 32);
    pdf.setFont('Roboto', 'normal');
    pdf.setFontSize(12);
    pdf.text(report.title, pageWidth - margin, 32, { align: 'right' });
  };

  report.sections.forEach((section, sectionIndex) => {
    if (sectionIndex) pdf.addPage();
    band();
    let y = 80;
    pdf.setFont('Roboto', 'bold');
    pdf.setFontSize(15);
    pdf.setTextColor(...BRAND_DARK);
    pdf.text(section.name, margin, y);
    pdf.setFont('Roboto', 'normal');
    pdf.setFontSize(9.5);
    pdf.setTextColor(...MUTED);
    pdf.text(`Period: ${report.period}`, margin, y + 16);
    pdf.text(`Generated: ${report.generated}`, pageWidth - margin, y + 16, { align: 'right' });
    y += 32;

    if (section.summary?.length) {
      const gap = 10;
      const boxWidth =
        (pageWidth - margin * 2 - gap * (section.summary.length - 1)) / section.summary.length;
      section.summary.forEach(([label, value], i) => {
        const x = margin + i * (boxWidth + gap);
        pdf.setFillColor(...STRIPE);
        pdf.setDrawColor(...LINE);
        pdf.roundedRect(x, y, boxWidth, 46, 6, 6, 'FD');
        pdf.setFillColor(...BRAND);
        pdf.rect(x, y + 6, 3, 34, 'F');
        pdf.setFont('Roboto', 'normal');
        pdf.setFontSize(8);
        pdf.setTextColor(...MUTED);
        pdf.text(label.toUpperCase(), x + 12, y + 17);
        pdf.setFont('Roboto', 'bold');
        pdf.setFontSize(14);
        pdf.setTextColor(...BRAND_DARK);
        pdf.text(String(value), x + 12, y + 36);
      });
      y += 60;
    }

    const columns = [{ header: '#', kind: 'number' }, ...section.columns];
    const body = section.rows.map((cells, index) => [
      String(index + 1),
      ...cells.map((c) => String(textOf(c))),
    ]);
    const columnStyles = {};
    columns.forEach((c, i) => {
      if (i === 0) columnStyles[i] = { halign: 'center', cellWidth: 22 };
      else if (c.kind === 'address') columnStyles[i] = { cellWidth: 'auto', minCellWidth: 140 };
      else if (c.kind === 'number') columnStyles[i] = { halign: 'right', cellWidth: 'wrap' };
      else if (c.kind === 'time') columnStyles[i] = { cellWidth: 70 };
    });

    autoTable(pdf, {
      startY: y,
      margin: { left: margin, right: margin, top: 70, bottom: 40 },
      head: [columns.map((c) => c.header)],
      body,
      foot: section.total ? [['', ...section.total.map((c) => String(textOf(c)))]] : undefined,
      showFoot: 'lastPage',
      theme: 'grid',
      styles: {
        font: 'Roboto',
        fontSize: 8.5,
        cellPadding: 4,
        lineColor: LINE,
        lineWidth: 0.5,
        textColor: [30, 41, 59],
        valign: 'top',
        overflow: 'linebreak',
      },
      headStyles: {
        fillColor: BRAND,
        textColor: 255,
        fontStyle: 'bold',
        halign: 'center',
        valign: 'middle',
      },
      footStyles: { fillColor: [224, 242, 241], textColor: BRAND_DARK, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: STRIPE },
      columnStyles,
      didParseCell: (data) => {
        if (data.section !== 'body' || data.column.index === 0) return;
        const source = section.rows[data.row.index]?.[data.column.index - 1];
        if (linkOf(source)) data.cell.styles.textColor = LINK;
      },
      didDrawCell: (data) => {
        if (data.section !== 'body' || data.column.index === 0) return;
        const link = linkOf(section.rows[data.row.index]?.[data.column.index - 1]);
        if (link) {
          pdf.link(data.cell.x, data.cell.y, data.cell.width, data.cell.height, { url: link });
        }
      },
      // later pages of a long table get the band too
      didDrawPage: band,
    });
  });

  // page numbers on all pages
  const pages = pdf.internal.getNumberOfPages();
  for (let i = 1; i <= pages; i += 1) {
    pdf.setPage(i);
    pdf.setFont('Roboto', 'normal');
    pdf.setFontSize(8);
    pdf.setTextColor(...MUTED);
    pdf.setDrawColor(...LINE);
    pdf.line(margin, pageHeight - 28, pageWidth - margin, pageHeight - 28);
    pdf.text('XMart Track · GPS fleet tracking', margin, pageHeight - 16);
    pdf.text(`Page ${i} of ${pages}`, pageWidth - margin, pageHeight - 16, { align: 'right' });
  }
  pdf.save(`${report.fileName}.pdf`);
};

export default async (report, format) => {
  const sections = report.sections.filter((s) => s.rows.length);
  if (!sections.length) return;
  const clean = { ...report, sections };
  if (format === 'pdf') {
    await exportPdf(clean);
  } else {
    await exportExcel(clean);
  }
};
