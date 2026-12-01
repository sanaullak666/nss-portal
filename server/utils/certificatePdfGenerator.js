const fs = require('fs');
const path = require('path');
const PDFDocument = require('pdfkit');
const QRCode = require('qrcode');

async function generateCertificatePdfBuffer(cert, verifyUrl) {
  const qrBuffer = await QRCode.toBuffer(verifyUrl, { width: 120, margin: 1 });

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 36 });
    const chunks = [];

    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const w = doc.page.width;
    const h = doc.page.height;

    // Outer double border
    doc.rect(20, 20, w - 40, h - 40).lineWidth(3).stroke('#0F1F5C');
    doc.rect(28, 28, w - 56, h - 56).lineWidth(1).stroke('#D97706');

    // Header band
    doc.rect(28, 28, w - 56, 86).fill('#0F1F5C');

    const puLogo = path.join(__dirname, '../../public/images/pondilogo.png');
    const nssLogo = path.join(__dirname, '../../public/images/nsslogo.jpg');
    if (fs.existsSync(puLogo)) {
      try {
        doc.image(puLogo, 48, 38, { height: 64 });
      } catch (e) {}
    }
    if (fs.existsSync(nssLogo)) {
      try {
        doc.image(nssLogo, w - 112, 38, { height: 64 });
      } catch (e) {}
    }

    doc
      .fillColor('#FFFFFF')
      .font('Helvetica-Bold')
      .fontSize(20)
      .text('PONDICHERRY UNIVERSITY', 120, 44, { align: 'center', width: w - 240 });
    doc
      .fillColor('#FDE68A')
      .font('Helvetica-Bold')
      .fontSize(12)
      .text('NATIONAL SERVICE SCHEME (NSS) WING', 120, 72, { align: 'center', width: w - 240 });
    doc
      .fillColor('#E2E8F0')
      .font('Helvetica')
      .fontSize(9.5)
      .text('"NOT ME, BUT YOU"', 120, 90, { align: 'center', width: w - 240 });

    // Certificate Title
    const isCompletion = cert.type === 'completion';
    doc
      .fillColor('#B91C1C')
      .font('Helvetica-Bold')
      .fontSize(24)
      .text(
        isCompletion ? 'CERTIFICATE OF NSS VOLUNTEER COMPLETION' : 'CERTIFICATE OF PARTICIPATION',
        60,
        142,
        { align: 'center', width: w - 120 }
      );

    doc
      .fillColor('#475569')
      .font('Helvetica')
      .fontSize(13)
      .text('This is to certify that', 60, 190, { align: 'center', width: w - 120 });

    doc
      .fillColor('#0F1F5C')
      .font('Helvetica-Bold')
      .fontSize(24)
      .text(String(cert.volunteer_name || '').toUpperCase(), 60, 218, {
        align: 'center',
        width: w - 120
      });

    doc
      .fillColor('#334155')
      .font('Helvetica')
      .fontSize(12)
      .text(
        `Registration ID: ${cert.reg_code || 'N/A'}  •  NSS Unit: ${cert.unit_number}  •  ${cert.department}`,
        60,
        254,
        { align: 'center', width: w - 120 }
      );

    if (isCompletion) {
      doc
        .fillColor('#1E293B')
        .font('Helvetica')
        .fontSize(13)
        .text(
          `has successfully completed ${cert.total_hours} hours of dedicated community service under the National Service Scheme (NSS), Pondicherry University, fulfilling the required ${cert.required_hours || 120} service hours.`,
          85,
          292,
          { align: 'center', width: w - 170, lineGap: 5 }
        );
    } else {
      const eventDateStr = cert.event_date ? String(cert.event_date).slice(0, 10) : '';
      doc
        .fillColor('#1E293B')
        .font('Helvetica')
        .fontSize(13)
        .text(
          `has actively participated in "${cert.event_title}" held on ${eventDateStr} at ${cert.venue || 'Pondicherry University'} (${cert.hours_credit} NSS service hours credited).`,
          85,
          292,
          { align: 'center', width: w - 170, lineGap: 5 }
        );
    }

    // QR Code & Verification Metadata
    doc.image(qrBuffer, 60, h - 165, { width: 95, height: 95 });
    doc
      .fillColor('#475569')
      .font('Helvetica-Bold')
      .fontSize(9)
      .text(`Verification Code: ${cert.verification_code}`, 168, h - 140)
      .font('Helvetica')
      .fontSize(8.5)
      .text(`Issued On: ${String(cert.issued_on).slice(0, 10)}`, 168, h - 124)
      .text(`Verify at: ${verifyUrl}`, 168, h - 108, { width: 320 });

    // Signatures
    doc
      .fillColor('#0F1F5C')
      .font('Helvetica-Bold')
      .fontSize(10.5)
      .text('NSS Unit Programme Officer', w - 270, h - 98, { width: 200, align: 'center' })
      .text('NSS Programme Coordinator, PU', w - 270, h - 62, { width: 200, align: 'center' });

    doc.end();
  });
}

module.exports = { generateCertificatePdfBuffer };
