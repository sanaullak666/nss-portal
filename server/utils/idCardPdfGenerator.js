const fs = require('fs');
const path = require('path');
const PDFDocument = require('pdfkit');
const QRCode = require('qrcode');

async function generateVolunteerIdCardPdfBuffer(volunteer, verifyUrl) {
  const qrBuffer = await QRCode.toBuffer(verifyUrl, { width: 140, margin: 1 });

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', layout: 'portrait', margin: 36 });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const cardW = 340;
    const cardH = 212;
    const startX = (doc.page.width - cardW) / 2;

    // FRONT OF ID CARD
    const frontY = 90;
    doc.roundedRect(startX, frontY, cardW, cardH, 12).fillAndStroke('#FFFFFF', '#CBD5E1');
    doc.save();
    doc.roundedRect(startX, frontY, cardW, 54, 12).clip();
    doc.rect(startX, frontY, cardW, 54).fill('#091442');
    doc.rect(startX, frontY + 50, cardW, 4).fill('#991B1B');
    doc.restore();

    const puLogo = path.join(__dirname, '../../public/images/pondilogo.png');
    const nssLogo = path.join(__dirname, '../../public/images/nsslogo.jpg');
    if (fs.existsSync(puLogo)) {
      try {
        doc.image(puLogo, startX + 14, frontY + 10, { height: 32 });
      } catch (e) {}
    }
    if (fs.existsSync(nssLogo)) {
      try {
        doc.image(nssLogo, startX + cardW - 46, frontY + 10, { height: 32 });
      } catch (e) {}
    }

    doc
      .fillColor('#FFFFFF')
      .font('Helvetica-Bold')
      .fontSize(10)
      .text('PONDICHERRY UNIVERSITY', startX + 52, frontY + 12, { width: cardW - 104, align: 'center' })
      .fillColor('#FCA5A5')
      .fontSize(7.5)
      .text('NATIONAL SERVICE SCHEME (NSS) · VOLUNTEER ID', startX + 52, frontY + 28, {
        width: cardW - 104,
        align: 'center'
      });

    // Avatar circle
    const initials = String(volunteer.name || 'NSS')
      .split(/\s+/)
      .slice(0, 2)
      .map((s) => s[0] || '')
      .join('')
      .toUpperCase();
    doc.circle(startX + 44, frontY + 104, 24).fill('#991B1B');
    doc
      .fillColor('#FFFFFF')
      .font('Helvetica-Bold')
      .fontSize(14)
      .text(initials, startX + 20, frontY + 97, { width: 48, align: 'center' });

    // Volunteer details
    doc
      .fillColor('#0F172A')
      .font('Helvetica-Bold')
      .fontSize(13)
      .text(String(volunteer.name || '').toUpperCase(), startX + 80, frontY + 72, { width: cardW - 96 });
    doc
      .fillColor('#991B1B')
      .font('Helvetica-Bold')
      .fontSize(9.5)
      .text(`ID: ${volunteer.reg_code || 'N/A'}`, startX + 80, frontY + 94);
    doc
      .fillColor('#334155')
      .font('Helvetica')
      .fontSize(8.5)
      .text(`Unit: ${volunteer.unit_number || 'N/A'}`, startX + 80, frontY + 110)
      .text(`Dept: ${volunteer.department || 'N/A'}`, startX + 80, frontY + 124, { width: cardW - 96 })
      .text(`${volunteer.course || ''} (${volunteer.year_of_study || ''})`, startX + 80, frontY + 146, {
        width: cardW - 96
      });

    // Bottom badges
    doc.roundedRect(startX + 16, frontY + 172, 92, 22, 6).fill('#FEF2F2');
    doc
      .fillColor('#991B1B')
      .font('Helvetica-Bold')
      .fontSize(8)
      .text(`Blood Group: ${volunteer.blood_group || 'N/A'}`, startX + 20, frontY + 179, {
        width: 84,
        align: 'center'
      });

    doc.roundedRect(startX + cardW - 112, frontY + 172, 96, 22, 6).fill('#DCFCE7');
    doc
      .fillColor('#15803D')
      .font('Helvetica-Bold')
      .fontSize(8)
      .text('ACTIVE VOLUNTEER', startX + cardW - 108, frontY + 179, { width: 88, align: 'center' });

    // BACK OF ID CARD
    const backY = frontY + cardH + 40;
    doc.roundedRect(startX, backY, cardW, cardH, 12).fillAndStroke('#F8FAFC', '#CBD5E1');
    doc.image(qrBuffer, startX + 20, backY + 34, { width: 100, height: 100 });

    doc
      .fillColor('#091442')
      .font('Helvetica-Bold')
      .fontSize(10.5)
      .text('NSS VOLUNTEER VERIFICATION', startX + 134, backY + 36, { width: cardW - 150 })
      .fillColor('#475569')
      .font('Helvetica')
      .fontSize(8.5)
      .text(`Univ Reg No: ${volunteer.univ_reg_no || 'N/A'}`, startX + 134, backY + 58)
      .text(`Contact: ${volunteer.contact_number || 'N/A'}`, startX + 134, backY + 74)
      .text('Scan QR code to verify active NSS volunteer status online.', startX + 134, backY + 96, {
        width: cardW - 150
      })
      .fillColor('#991B1B')
      .font('Helvetica-Bold')
      .fontSize(8.5)
      .text('"NOT ME, BUT YOU"', startX + 134, backY + 148)
      .fillColor('#64748B')
      .font('Helvetica')
      .fontSize(7.5)
      .text('NSS Programme Coordinator · Pondicherry University', startX + 20, backY + 182, {
        width: cardW - 40,
        align: 'center'
      });

    doc.end();
  });
}

module.exports = { generateVolunteerIdCardPdfBuffer };
