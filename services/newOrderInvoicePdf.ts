import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import type { AuthoritativeInvoiceSnapshot } from './newCustomerOrderRules';

// WinAnsi-safe text normalizer so standard PDF fonts never fail on currency symbols or extended glyphs
function safePdfText(input: unknown): string {
  return String(input ?? '')
    .replace(/₹/g, 'Rs. ')
    .replace(/–|—/g, '-')
    .replace(/•|·/g, '|')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function formatMoney(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `Rs. ${safe.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function wrapLines(text: string, maxChars: number): string[] {
  const clean = safePdfText(text);
  if (!clean) return [];
  const words = clean.split(' ');
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    if (!current) {
      current = w;
    } else if (current.length + 1 + w.length <= maxChars) {
      current = `${current} ${w}`;
    } else {
      lines.push(current);
      current = w;
    }
  }
  if (current) lines.push(current);
  return lines;
}

/**
 * Generates one authoritative, PicklePro-branded A4 PDF invoice directly from
 * the persisted order invoice snapshot so both Customer and Manufacturer receive
 * byte-consistent invoice details.
 */
export async function generateOrderInvoicePdfBytes(
  invoice: AuthoritativeInvoiceSnapshot
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(`Invoice ${safePdfText(invoice.invoiceNumber)}`);
  pdfDoc.setAuthor(safePdfText(invoice.manufacturer.businessName));
  pdfDoc.setSubject(`PicklePro Order ${safePdfText(invoice.orderNumber)}`);

  const page = pdfDoc.addPage([595.28, 841.89]); // A4 portrait
  const { width, height } = page.getSize();
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  // PicklePro Brand Palette
  const chilliRed = rgb(168 / 255, 22 / 255, 26 / 255); // #A8161A
  const warmCream = rgb(255 / 255, 243 / 255, 223 / 255); // #FFF3DF
  const turmeric = rgb(242 / 255, 181 / 255, 58 / 255); // #F2B53A
  const inkDark = rgb(44 / 255, 16 / 255, 16 / 255);
  const inkMuted = rgb(108 / 255, 78 / 255, 74 / 255);
  const borderLight = rgb(225 / 255, 206 / 255, 186 / 255);
  const white = rgb(1, 1, 1);

  const margin = 42;
  const contentWidth = width - margin * 2;

  // 1. Brand Header Banner
  const headerH = 88;
  page.drawRectangle({
    x: 0,
    y: height - headerH,
    width,
    height: headerH,
    color: chilliRed,
  });
  page.drawRectangle({
    x: 0,
    y: height - headerH - 4,
    width,
    height: 4,
    color: turmeric,
  });

  page.drawText('MA INTI PACHALLU · PICKLEPRO', {
    x: margin,
    y: height - 36,
    size: 18,
    font: fontBold,
    color: warmCream,
  });
  page.drawText('OFFICIAL ORDER TAX / BILL INVOICE', {
    x: margin,
    y: height - 56,
    size: 10,
    font: fontRegular,
    color: turmeric,
  });

  const invBadgeText = safePdfText(`INVOICE #${invoice.invoiceNumber}`);
  const invBadgeWidth = fontBold.widthOfTextAtSize(invBadgeText, 11);
  page.drawText(invBadgeText, {
    x: width - margin - invBadgeWidth,
    y: height - 38,
    size: 11,
    font: fontBold,
    color: white,
  });
  const ordBadgeText = safePdfText(`ORDER #${invoice.orderNumber}`);
  const ordBadgeWidth = fontRegular.widthOfTextAtSize(ordBadgeText, 9.5);
  page.drawText(ordBadgeText, {
    x: width - margin - ordBadgeWidth,
    y: height - 54,
    size: 9.5,
    font: fontRegular,
    color: warmCream,
  });
  const invDateFormatted = safePdfText(
    `Date: ${String(invoice.invoiceDate || '').slice(0, 10) || new Date().toISOString().slice(0, 10)}`
  );
  const invDateWidth = fontRegular.widthOfTextAtSize(invDateFormatted, 9);
  page.drawText(invDateFormatted, {
    x: width - margin - invDateWidth,
    y: height - 69,
    size: 9,
    font: fontRegular,
    color: warmCream,
  });

  // 2. Manufacturer & Customer Details Cards
  let y = height - headerH - 26;
  const colGap = 16;
  const colWidth = (contentWidth - colGap) / 2;
  const boxHeight = 114;

  // Manufacturer Box
  page.drawRectangle({
    x: margin,
    y: y - boxHeight,
    width: colWidth,
    height: boxHeight,
    color: warmCream,
    borderColor: borderLight,
    borderWidth: 1,
  });
  page.drawText('SOLD & FULFILLED BY (MANUFACTURER)', {
    x: margin + 12,
    y: y - 18,
    size: 8.5,
    font: fontBold,
    color: chilliRed,
  });
  let mY = y - 34;
  page.drawText(safePdfText(invoice.manufacturer.businessName), {
    x: margin + 12,
    y: mY,
    size: 11,
    font: fontBold,
    color: inkDark,
  });
  mY -= 14;
  for (const line of wrapLines(invoice.manufacturer.address, 40).slice(0, 2)) {
    page.drawText(line, { x: margin + 12, y: mY, size: 8.5, font: fontRegular, color: inkMuted });
    mY -= 12;
  }
  const mContact = [invoice.manufacturer.contactPhone, invoice.manufacturer.contactEmail]
    .filter(Boolean)
    .join(' | ');
  if (mContact) {
    page.drawText(safePdfText(mContact).slice(0, 44), {
      x: margin + 12,
      y: mY,
      size: 8.5,
      font: fontRegular,
      color: inkMuted,
    });
    mY -= 12;
  }
  const regulatory = [
    invoice.manufacturer.gstin ? `GSTIN: ${invoice.manufacturer.gstin}` : '',
    invoice.manufacturer.fssai ? `FSSAI: ${invoice.manufacturer.fssai}` : '',
  ]
    .filter(Boolean)
    .join(' | ');
  if (regulatory) {
    page.drawText(safePdfText(regulatory).slice(0, 44), {
      x: margin + 12,
      y: mY,
      size: 8.5,
      font: fontBold,
      color: inkDark,
    });
  }

  // Customer Box
  const rightX = margin + colWidth + colGap;
  page.drawRectangle({
    x: rightX,
    y: y - boxHeight,
    width: colWidth,
    height: boxHeight,
    color: warmCream,
    borderColor: borderLight,
    borderWidth: 1,
  });
  page.drawText('BILLED & DELIVERED TO (CUSTOMER)', {
    x: rightX + 12,
    y: y - 18,
    size: 8.5,
    font: fontBold,
    color: chilliRed,
  });
  let cY = y - 34;
  page.drawText(safePdfText(invoice.customer.name), {
    x: rightX + 12,
    y: cY,
    size: 11,
    font: fontBold,
    color: inkDark,
  });
  cY -= 14;
  if (invoice.customer.phone) {
    page.drawText(safePdfText(`Phone: ${invoice.customer.phone}`), {
      x: rightX + 12,
      y: cY,
      size: 8.5,
      font: fontRegular,
      color: inkMuted,
    });
    cY -= 12;
  }
  if (invoice.customer.email) {
    page.drawText(safePdfText(`Email: ${invoice.customer.email}`).slice(0, 44), {
      x: rightX + 12,
      y: cY,
      size: 8.5,
      font: fontRegular,
      color: inkMuted,
    });
    cY -= 12;
  }
  for (const line of wrapLines(invoice.customer.deliveryAddress, 40).slice(0, 3)) {
    page.drawText(line, { x: rightX + 12, y: cY, size: 8.5, font: fontRegular, color: inkMuted });
    cY -= 12;
  }

  // 3. Payment Strip
  y = y - boxHeight - 16;
  const stripH = 30;
  page.drawRectangle({
    x: margin,
    y: y - stripH,
    width: contentWidth,
    height: stripH,
    color: rgb(250 / 255, 245 / 255, 238 / 255),
    borderColor: borderLight,
    borderWidth: 1,
  });
  page.drawText(safePdfText(`Payment Method: ${invoice.paymentMethod}`), {
    x: margin + 12,
    y: y - 19,
    size: 9,
    font: fontBold,
    color: inkDark,
  });
  page.drawText(safePdfText(`Payment Status: ${invoice.paymentStatus}`), {
    x: margin + 210,
    y: y - 19,
    size: 9,
    font: fontBold,
    color: chilliRed,
  });
  if (invoice.transactionRef) {
    page.drawText(safePdfText(`Ref: ${invoice.transactionRef}`).slice(0, 28), {
      x: margin + 360,
      y: y - 19,
      size: 8.5,
      font: fontRegular,
      color: inkMuted,
    });
  }

  // 4. Itemized Table
  y = y - stripH - 22;
  const rowH = 24;
  page.drawRectangle({
    x: margin,
    y: y - rowH,
    width: contentWidth,
    height: rowH,
    color: chilliRed,
  });

  const colProductX = margin + 10;
  const colQtyX = margin + 255;
  const colUnitX = margin + 340;
  const colTotalX = margin + 430;

  page.drawText('PICKLE PRODUCT', { x: colProductX, y: y - 15, size: 8.5, font: fontBold, color: warmCream });
  page.drawText('QTY / PACK', { x: colQtyX, y: y - 15, size: 8.5, font: fontBold, color: warmCream });
  page.drawText('UNIT PRICE', { x: colUnitX, y: y - 15, size: 8.5, font: fontBold, color: warmCream });
  page.drawText('LINE TOTAL', { x: colTotalX, y: y - 15, size: 8.5, font: fontBold, color: warmCream });

  y -= rowH;

  for (let i = 0; i < invoice.items.length; i++) {
    const item = invoice.items[i];
    if (y < 190) break; // Safety guard to preserve totals block cleanly on page 1
    if (i % 2 === 1) {
      page.drawRectangle({
        x: margin,
        y: y - rowH,
        width: contentWidth,
        height: rowH,
        color: rgb(253 / 255, 249 / 255, 242 / 255),
      });
    }
    page.drawLine({
      start: { x: margin, y: y - rowH },
      end: { x: margin + contentWidth, y: y - rowH },
      thickness: 0.6,
      color: borderLight,
    });

    page.drawText(safePdfText(item.productName).slice(0, 38), {
      x: colProductX,
      y: y - 15,
      size: 9.2,
      font: fontBold,
      color: inkDark,
    });
    page.drawText(safePdfText(`${item.quantity} x ${item.sizeLabel}`), {
      x: colQtyX,
      y: y - 15,
      size: 9,
      font: fontRegular,
      color: inkMuted,
    });
    page.drawText(safePdfText(formatMoney(item.unitPrice)), {
      x: colUnitX,
      y: y - 15,
      size: 9,
      font: fontRegular,
      color: inkDark,
    });
    page.drawText(safePdfText(formatMoney(item.lineTotal)), {
      x: colTotalX,
      y: y - 15,
      size: 9.2,
      font: fontBold,
      color: inkDark,
    });
    y -= rowH;
  }

  // 5. Financial Totals Summary Box
  y -= 18;
  const summaryW = 240;
  const summaryX = width - margin - summaryW;

  const drawSummaryRow = (label: string, value: string, bold = false, highlight = false) => {
    if (highlight) {
      page.drawRectangle({
        x: summaryX - 8,
        y: y - 6,
        width: summaryW + 8,
        height: 22,
        color: warmCream,
        borderColor: turmeric,
        borderWidth: 1,
      });
    }
    page.drawText(safePdfText(label), {
      x: summaryX,
      y: y + 1,
      size: bold ? 10 : 9,
      font: bold ? fontBold : fontRegular,
      color: highlight ? chilliRed : inkDark,
    });
    const valStr = safePdfText(value);
    const valFont = bold ? fontBold : fontRegular;
    const valW = valFont.widthOfTextAtSize(valStr, bold ? 10 : 9);
    page.drawText(valStr, {
      x: width - margin - valW,
      y: y + 1,
      size: bold ? 10 : 9,
      font: valFont,
      color: highlight ? chilliRed : inkDark,
    });
    y -= bold ? 22 : 17;
  };

  drawSummaryRow('Subtotal', formatMoney(invoice.subtotal));
  if (invoice.discountAmount > 0) {
    drawSummaryRow('Discount', `- ${formatMoney(invoice.discountAmount)}`);
  }
  if (invoice.deliveryCharge > 0) {
    drawSummaryRow('Delivery Charges', formatMoney(invoice.deliveryCharge));
  }
  if (invoice.taxAmount > 0) {
    drawSummaryRow(invoice.taxLabel || 'Applicable Tax', formatMoney(invoice.taxAmount));
  }
  drawSummaryRow('Grand Total', formatMoney(invoice.grandTotal), true, true);
  drawSummaryRow('Amount Paid', formatMoney(invoice.amountPaid));
  drawSummaryRow('Amount Due', formatMoney(invoice.amountDue), invoice.amountDue > 0);

  // 6. Footer
  page.drawLine({
    start: { x: margin, y: 66 },
    end: { x: width - margin, y: 66 },
    thickness: 0.8,
    color: borderLight,
  });
  page.drawText(
    'This is an authoritative computer-generated invoice issued via PicklePro / MA INTI PACHALLU.',
    {
      x: margin,
      y: 50,
      size: 8,
      font: fontRegular,
      color: inkMuted,
    }
  );
  page.drawText(
    'Item prices and quantities reflect the exact snapshot captured at order placement.',
    {
      x: margin,
      y: 38,
      size: 8,
      font: fontRegular,
      color: inkMuted,
    }
  );

  return pdfDoc.save();
}
