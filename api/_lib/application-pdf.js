/**
 * Professional completed-application PDF builder (pdf-lib).
 * Uses the real Four Elements logo asset from /images/logo-hero-mark.png.
 */
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

const __dirname = dirname(fileURLToPath(import.meta.url));

const PAGE_WIDTH = 612; // Letter
const PAGE_HEIGHT = 792;
const MARGIN_X = 48;
const MARGIN_TOP = 48;
const MARGIN_BOTTOM = 52;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_X * 2;
const NAVY = rgb(10 / 255, 37 / 255, 64 / 255);
const TEXT = rgb(18 / 255, 35 / 255, 58 / 255);
const MUTED = rgb(90 / 255, 100 / 255, 115 / 255);
const RULE = rgb(200 / 255, 208 / 255, 220 / 255);
const LIGHT = rgb(245 / 255, 247 / 255, 250 / 255);

let cachedLogoBytes = null;

export function loadLogoBytes() {
  if (cachedLogoBytes) return cachedLogoBytes;
  const candidates = [
    join(process.cwd(), "images", "logo-hero-mark.png"),
    join(__dirname, "assets", "logo-hero-mark.png"),
    join(__dirname, "..", "..", "images", "logo-hero-mark.png"),
  ];
  for (const path of candidates) {
    if (existsSync(path)) {
      cachedLogoBytes = readFileSync(path);
      return cachedLogoBytes;
    }
  }
  throw new Error("Four Elements logo asset was not found for PDF generation.");
}

function sanitize(value) {
  return String(value ?? "")
    .replace(/\r\n/g, "\n")
    .replace(/\0/g, "")
    .trim();
}

function wrapLines(font, text, size, maxWidth) {
  const raw = sanitize(text) || "—";
  const paragraphs = raw.split("\n");
  const lines = [];
  for (const para of paragraphs) {
    if (!para.trim()) {
      lines.push("");
      continue;
    }
    const words = para.split(/\s+/);
    let current = "";
    for (const word of words) {
      const next = current ? `${current} ${word}` : word;
      if (font.widthOfTextAtSize(next, size) <= maxWidth) {
        current = next;
      } else {
        if (current) lines.push(current);
        // Hard-break very long tokens
        if (font.widthOfTextAtSize(word, size) > maxWidth) {
          let chunk = "";
          for (const ch of word) {
            const trial = chunk + ch;
            if (font.widthOfTextAtSize(trial, size) > maxWidth) {
              if (chunk) lines.push(chunk);
              chunk = ch;
            } else {
              chunk = trial;
            }
          }
          current = chunk;
        } else {
          current = word;
        }
      }
    }
    if (current) lines.push(current);
  }
  return lines.length ? lines : ["—"];
}

/**
 * @param {object} opts
 * @param {'non-dot'|'dot-cdl'} opts.kind
 * @param {string} opts.applicantName
 * @param {string} opts.position
 * @param {string} opts.applicationDate
 * @param {Array<{title:string, rows:Array<{label:string,value:string}>}>} opts.sections
 * @param {string} [opts.signaturePngBase64] data URL or raw base64
 * @param {string} [opts.printedName]
 * @param {string} [opts.signatureDate]
 */
export async function buildApplicationPdf(opts) {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdf.embedFont(StandardFonts.HelveticaBold);

  let logoImage = null;
  try {
    logoImage = await pdf.embedPng(loadLogoBytes());
  } catch {
    logoImage = null;
  }

  let signatureImage = null;
  if (opts.signaturePngBase64) {
    try {
      const raw = String(opts.signaturePngBase64).replace(
        /^data:image\/png;base64,/,
        ""
      );
      const bytes = Uint8Array.from(Buffer.from(raw, "base64"));
      signatureImage = await pdf.embedPng(bytes);
    } catch {
      signatureImage = null;
    }
  }

  const title =
    opts.kind === "dot-cdl"
      ? "DOT/CDL DRIVER EMPLOYMENT APPLICATION"
      : "NON-DOT EMPLOYMENT APPLICATION";

  const state = {
    page: null,
    y: 0,
    pageNumber: 0,
  };

  function drawFooter(page, pageNumber) {
    page.drawLine({
      start: { x: MARGIN_X, y: MARGIN_BOTTOM - 14 },
      end: { x: PAGE_WIDTH - MARGIN_X, y: MARGIN_BOTTOM - 14 },
      thickness: 0.6,
      color: RULE,
    });
    page.drawText(
      "4 Elements Oilfield Services LLC · 1400 W. Derrick Rd., Carlsbad, NM 88220",
      {
        x: MARGIN_X,
        y: 28,
        size: 8,
        font,
        color: MUTED,
      }
    );
    const label = `Page ${pageNumber}`;
    const w = font.widthOfTextAtSize(label, 8);
    page.drawText(label, {
      x: PAGE_WIDTH - MARGIN_X - w,
      y: 28,
      size: 8,
      font,
      color: MUTED,
    });
  }

  function addPage() {
    if (state.page) drawFooter(state.page, state.pageNumber);
    state.page = pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    state.pageNumber += 1;
    state.y = PAGE_HEIGHT - MARGIN_TOP;
    return state.page;
  }

  function ensureSpace(needed) {
    if (state.y - needed < MARGIN_BOTTOM) addPage();
  }

  function drawHeader() {
    addPage();
    const page = state.page;
    let textLeft = MARGIN_X;

    if (logoImage) {
      const maxH = 56;
      const maxW = 120;
      const scale = Math.min(maxW / logoImage.width, maxH / logoImage.height);
      const w = logoImage.width * scale;
      const h = logoImage.height * scale;
      page.drawImage(logoImage, {
        x: MARGIN_X,
        y: state.y - h,
        width: w,
        height: h,
      });
      textLeft = MARGIN_X + w + 14;
    }

    page.drawText("Four Elements Oilfield Services LLC", {
      x: textLeft,
      y: state.y - 16,
      size: 13,
      font: fontBold,
      color: NAVY,
    });
    page.drawText(title, {
      x: textLeft,
      y: state.y - 34,
      size: 11,
      font: fontBold,
      color: TEXT,
    });

    state.y -= 68;
    page.drawLine({
      start: { x: MARGIN_X, y: state.y },
      end: { x: PAGE_WIDTH - MARGIN_X, y: state.y },
      thickness: 1.2,
      color: NAVY,
    });
    state.y -= 16;

    const meta = [
      ["Applicant", opts.applicantName],
      ["Position", opts.position],
      ["Application Date", opts.applicationDate],
    ];
    for (const [label, value] of meta) {
      ensureSpace(16);
      page.drawText(`${label}:`, {
        x: MARGIN_X,
        y: state.y,
        size: 10,
        font: fontBold,
        color: NAVY,
      });
      const lines = wrapLines(font, value, 10, CONTENT_WIDTH - 120);
      let x = MARGIN_X + 110;
      for (let i = 0; i < lines.length; i++) {
        if (i > 0) {
          state.y -= 13;
          ensureSpace(13);
          x = MARGIN_X + 110;
        }
        state.page.drawText(lines[i], {
          x,
          y: state.y,
          size: 10,
          font,
          color: TEXT,
        });
      }
      state.y -= 16;
    }
    state.y -= 6;
  }

  function drawSectionTitle(titleText) {
    ensureSpace(34);
    state.page.drawRectangle({
      x: MARGIN_X,
      y: state.y - 16,
      width: CONTENT_WIDTH,
      height: 20,
      color: NAVY,
    });
    state.page.drawText(titleText.toUpperCase(), {
      x: MARGIN_X + 8,
      y: state.y - 11,
      size: 9,
      font: fontBold,
      color: rgb(1, 1, 1),
    });
    state.y -= 28;
  }

  function drawField(label, value) {
    const labelSize = 9;
    const valueSize = 10;
    const labelWidth = 150;
    const valueWidth = CONTENT_WIDTH - labelWidth - 8;
    const lines = wrapLines(font, value, valueSize, valueWidth);
    const blockHeight = Math.max(16, lines.length * 13 + 6);
    ensureSpace(blockHeight + 4);

    state.page.drawRectangle({
      x: MARGIN_X,
      y: state.y - blockHeight + 4,
      width: CONTENT_WIDTH,
      height: blockHeight,
      color: LIGHT,
      borderColor: RULE,
      borderWidth: 0.4,
    });

    const labelLines = wrapLines(fontBold, label, labelSize, labelWidth - 8);
    let ly = state.y - 2;
    for (const ll of labelLines) {
      state.page.drawText(ll, {
        x: MARGIN_X + 6,
        y: ly - 10,
        size: labelSize,
        font: fontBold,
        color: NAVY,
      });
      ly -= 11;
    }

    let vy = state.y - 2;
    for (const line of lines) {
      state.page.drawText(line, {
        x: MARGIN_X + labelWidth + 4,
        y: vy - 10,
        size: valueSize,
        font,
        color: TEXT,
      });
      vy -= 13;
    }
    state.y -= blockHeight + 6;
  }

  function drawSignatureImage() {
    ensureSpace(110);
    state.page.drawText("Applicant Signature", {
      x: MARGIN_X,
      y: state.y,
      size: 9,
      font: fontBold,
      color: NAVY,
    });
    state.y -= 8;
    const boxH = 78;
    state.page.drawRectangle({
      x: MARGIN_X,
      y: state.y - boxH,
      width: CONTENT_WIDTH,
      height: boxH,
      borderColor: RULE,
      borderWidth: 1,
      color: rgb(1, 1, 1),
    });

    if (signatureImage) {
      const maxW = CONTENT_WIDTH - 24;
      const maxH = boxH - 16;
      const scale = Math.min(
        maxW / signatureImage.width,
        maxH / signatureImage.height
      );
      const w = signatureImage.width * scale;
      const h = signatureImage.height * scale;
      state.page.drawImage(signatureImage, {
        x: MARGIN_X + 12,
        y: state.y - boxH + (boxH - h) / 2,
        width: w,
        height: h,
      });
    } else {
      state.page.drawText("(Signature not available)", {
        x: MARGIN_X + 12,
        y: state.y - boxH / 2,
        size: 10,
        font,
        color: MUTED,
      });
    }
    state.y -= boxH + 14;
  }

  drawHeader();

  for (const section of opts.sections || []) {
    if (!section || !section.title) continue;
    drawSectionTitle(section.title);
    for (const row of section.rows || []) {
      if (/signature image|draw your signature/i.test(row.label || "")) continue;
      drawField(row.label, row.value);
    }
    if (/certification|signature/i.test(section.title)) {
      drawSignatureImage();
    }
  }

  // If no certification section was provided, still place signature.
  if (
    !(opts.sections || []).some((s) => /certification|signature/i.test(s.title || ""))
  ) {
    drawSectionTitle("Certification & Signature");
    if (opts.printedName) drawField("Printed Name", opts.printedName);
    if (opts.signatureDate) drawField("Date", opts.signatureDate);
    drawSignatureImage();
  }

  drawFooter(state.page, state.pageNumber);

  const bytes = await pdf.save();
  return Buffer.from(bytes);
}
