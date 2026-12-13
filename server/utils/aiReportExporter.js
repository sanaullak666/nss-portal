const PDFDocument = require('pdfkit');
const ExcelJS = require('exceljs');

async function generateAiReportPdfBuffer(report) {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({ margin: 40, size: 'A4' });
      const chunks = [];
      doc.on('data', (chunk) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      // Header Banner
      doc.rect(0, 0, doc.page.width, 82).fill('#091442');
      doc
        .fillColor('#FFFFFF')
        .font('Helvetica-Bold')
        .fontSize(15)
        .text('Pondicherry University - NSS Administrative Report', 40, 22);
      doc
        .font('Helvetica')
        .fontSize(10)
        .fillColor('#CBD5E1')
        .text(report.title || 'NSS Report', 40, 44);
      doc
        .fontSize(8.5)
        .text(
          `Filters: Academic Year: ${report.filters?.academicYear || 'All'} | Unit: ${
            report.filters?.unit || 'All Units'
          } | Generated: ${new Date(report.generatedAt || Date.now()).toLocaleString('en-IN', {
            timeZone: 'Asia/Kolkata'
          })} IST`,
          40,
          60
        );

      doc.moveDown(3);
      doc.fillColor('#172033');

      // KPI Summary Line
      if (Array.isArray(report.kpis) && report.kpis.length > 0) {
        doc.font('Helvetica-Bold').fontSize(11).fillColor('#991B1B').text('Key Metrics', 40);
        doc.moveDown(0.3);
        doc.font('Helvetica').fontSize(9.5).fillColor('#172033');
        for (const kpi of report.kpis) {
          doc.text(`• ${kpi.label}: ${kpi.value}`);
        }
        doc.moveDown(0.8);
      }

      // Narrative Summary
      if (report.narrative) {
        doc.font('Helvetica-Bold').fontSize(11).fillColor('#0F1F5C').text('Executive Summary');
        doc.moveDown(0.3);
        doc
          .font('Helvetica')
          .fontSize(9.5)
          .fillColor('#334155')
          .text(String(report.narrative).replace(/[*#`]/g, ''), { align: 'left', lineGap: 2 });
        doc.moveDown(0.9);
      }

      // Structured Sections
      for (const sec of report.sections || []) {
        if (doc.y > 700) doc.addPage();
        doc.font('Helvetica-Bold').fontSize(11).fillColor('#991B1B').text(sec.heading || 'Section');
        doc.moveDown(0.3);

        if (!sec.rows || sec.rows.length === 0) {
          doc.font('Helvetica').fontSize(9).fillColor('#64748B').text('No records available for selected filters.');
          doc.moveDown(0.6);
          continue;
        }

        doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#0F172A').text(sec.columns.join('  |  '));
        doc.moveDown(0.2);
        doc.font('Helvetica').fontSize(8.5).fillColor('#334155');

        for (const row of sec.rows.slice(0, 60)) {
          if (doc.y > 760) doc.addPage();
          doc.text(row.map((cell) => String(cell ?? '-')).join('  |  '));
        }
        doc.moveDown(0.8);
      }

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}

async function exportAiReportToExcel(report, res) {
  const workbook = new ExcelJS.Workbook();
  const overview = workbook.addWorksheet('Executive Summary');

  overview.columns = [
    { header: 'Field', key: 'field', width: 28 },
    { header: 'Value', key: 'value', width: 65 }
  ];
  overview.getRow(1).font = { bold: true, color: { argb: 'FFFFFF' } };
  overview.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: '091442' } };

  overview.addRow({ field: 'Report Title', value: report.title || 'NSS Report' });
  overview.addRow({ field: 'Academic Year Filter', value: report.filters?.academicYear || 'All' });
  overview.addRow({ field: 'NSS Unit Filter', value: report.filters?.unit || 'All Units' });
  overview.addRow({ field: 'Generated At', value: report.generatedAt || new Date().toISOString() });
  for (const kpi of report.kpis || []) {
    overview.addRow({ field: kpi.label, value: kpi.value });
  }
  overview.addRow({ field: 'Executive Narrative', value: String(report.narrative || '').replace(/[*#`]/g, '') });

  (report.sections || []).forEach((sec, idx) => {
    const safeName = String(sec.heading || `Section_${idx + 1}`)
      .replace(/[\\/*?:[\]]/g, '')
      .slice(0, 28);
    const sheet = workbook.addWorksheet(safeName || `Sheet_${idx + 1}`);
    sheet.columns = (sec.columns || []).map((col, cIdx) => ({
      header: col,
      key: `c${cIdx}`,
      width: Math.max(16, Math.min(34, col.length + 8))
    }));
    sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFF' } };
    sheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: '991B1B' } };

    for (const row of sec.rows || []) {
      const obj = {};
      (sec.columns || []).forEach((_, cIdx) => {
        obj[`c${cIdx}`] = row[cIdx];
      });
      sheet.addRow(obj);
    }
  });

  const safeFile = String(report.reportType || 'nss_report').replace(/[^a-zA-Z0-9_-]/g, '_');
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="NSS_AI_${safeFile}_Report.xlsx"`);
  await workbook.xlsx.write(res);
  res.end();
}

module.exports = {
  generateAiReportPdfBuffer,
  exportAiReportToExcel
};
