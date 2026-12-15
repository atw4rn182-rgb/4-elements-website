/**
 * Generate blank printable employment application PDFs (US Letter).
 * Uses the official Four Elements logo from images/logo-hero-mark.png.
 * Does not modify the completed-application email/PDF pipeline.
 */
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "..");
const outDir = join(root, "forms");

const PAGE_WIDTH = 612;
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

function loadLogoBytes() {
  const path = join(root, "images", "logo-hero-mark.png");
  if (!existsSync(path)) {
    throw new Error("Official logo not found at images/logo-hero-mark.png");
  }
  return readFileSync(path);
}

function wrapLines(font, text, size, maxWidth) {
  const raw = String(text ?? "");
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
  return lines.length ? lines : [""];
}

async function createBlankPdf({ title, subtitle, buildBody }) {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const logoImage = await pdf.embedPng(loadLogoBytes());

  const state = { page: null, y: 0, pageNumber: 0 };

  function drawFooter(page, pageNumber) {
    page.drawLine({
      start: { x: MARGIN_X, y: MARGIN_BOTTOM - 14 },
      end: { x: PAGE_WIDTH - MARGIN_X, y: MARGIN_BOTTOM - 14 },
      thickness: 0.6,
      color: RULE,
    });
    page.drawText(
      "4 Elements Oilfield Services LLC · 1400 W. Derrick Rd., Carlsbad, NM 88220 · (575) 941-3311",
      {
        x: MARGIN_X,
        y: 28,
        size: 7.5,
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
    const textLeft = MARGIN_X + w + 14;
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
    if (subtitle) {
      page.drawText(subtitle, {
        x: textLeft,
        y: state.y - 50,
        size: 8.5,
        font,
        color: MUTED,
      });
    }
    state.y -= 68;
    page.drawLine({
      start: { x: MARGIN_X, y: state.y },
      end: { x: PAGE_WIDTH - MARGIN_X, y: state.y },
      thickness: 1.2,
      color: NAVY,
    });
    state.y -= 14;
  }

  function drawNote(text) {
    const lines = wrapLines(font, text, 8.5, CONTENT_WIDTH);
    ensureSpace(lines.length * 11 + 8);
    for (const line of lines) {
      state.page.drawText(line, {
        x: MARGIN_X,
        y: state.y - 9,
        size: 8.5,
        font,
        color: MUTED,
      });
      state.y -= 11;
    }
    state.y -= 6;
  }

  function drawSection(titleText) {
    ensureSpace(34);
    state.y -= 4;
    state.page.drawRectangle({
      x: MARGIN_X,
      y: state.y - 18,
      width: CONTENT_WIDTH,
      height: 18,
      color: LIGHT,
    });
    state.page.drawText(titleText, {
      x: MARGIN_X + 6,
      y: state.y - 13,
      size: 10,
      font: fontBold,
      color: NAVY,
    });
    state.y -= 28;
  }

  function drawLineField(label, gap = 16) {
    ensureSpace(gap + 14);
    state.page.drawText(label, {
      x: MARGIN_X,
      y: state.y - 10,
      size: 9,
      font: fontBold,
      color: TEXT,
    });
    state.y -= 14;
    state.page.drawLine({
      start: { x: MARGIN_X, y: state.y },
      end: { x: PAGE_WIDTH - MARGIN_X, y: state.y },
      thickness: 0.7,
      color: RULE,
    });
    state.y -= gap;
  }

  function drawTwoColFields(leftLabel, rightLabel, gap = 16) {
    ensureSpace(gap + 14);
    const mid = MARGIN_X + CONTENT_WIDTH / 2;
    const colGap = 12;
    const colW = CONTENT_WIDTH / 2 - colGap;
    state.page.drawText(leftLabel, {
      x: MARGIN_X,
      y: state.y - 10,
      size: 9,
      font: fontBold,
      color: TEXT,
    });
    state.page.drawText(rightLabel, {
      x: mid + colGap,
      y: state.y - 10,
      size: 9,
      font: fontBold,
      color: TEXT,
    });
    state.y -= 14;
    state.page.drawLine({
      start: { x: MARGIN_X, y: state.y },
      end: { x: MARGIN_X + colW, y: state.y },
      thickness: 0.7,
      color: RULE,
    });
    state.page.drawLine({
      start: { x: mid + colGap, y: state.y },
      end: { x: PAGE_WIDTH - MARGIN_X, y: state.y },
      thickness: 0.7,
      color: RULE,
    });
    state.y -= gap;
  }

  function drawWritingBox(label, lines = 3) {
    const boxH = lines * 16 + 8;
    ensureSpace(boxH + 18);
    state.page.drawText(label, {
      x: MARGIN_X,
      y: state.y - 10,
      size: 9,
      font: fontBold,
      color: TEXT,
    });
    state.y -= 14;
    const boxTop = state.y;
    state.page.drawRectangle({
      x: MARGIN_X,
      y: boxTop - boxH,
      width: CONTENT_WIDTH,
      height: boxH,
      borderColor: RULE,
      borderWidth: 0.8,
    });
    for (let i = 1; i < lines; i++) {
      const y = boxTop - 8 - i * 16;
      state.page.drawLine({
        start: { x: MARGIN_X + 4, y },
        end: { x: PAGE_WIDTH - MARGIN_X - 4, y },
        thickness: 0.4,
        color: RULE,
      });
    }
    state.y = boxTop - boxH - 10;
  }

  function drawCheckbox(label) {
    const lines = wrapLines(font, label, 9, CONTENT_WIDTH - 18);
    ensureSpace(lines.length * 11 + 8);
    const boxY = state.y - 11;
    state.page.drawRectangle({
      x: MARGIN_X,
      y: boxY,
      width: 10,
      height: 10,
      borderColor: TEXT,
      borderWidth: 1,
    });
    let ly = state.y - 10;
    for (const line of lines) {
      state.page.drawText(line, {
        x: MARGIN_X + 16,
        y: ly,
        size: 9,
        font,
        color: TEXT,
      });
      ly -= 11;
    }
    state.y = ly - 4;
  }

  function drawCheckboxRow(options) {
    ensureSpace(18);
    let x = MARGIN_X;
    for (const opt of options) {
      state.page.drawRectangle({
        x,
        y: state.y - 11,
        width: 10,
        height: 10,
        borderColor: TEXT,
        borderWidth: 1,
      });
      state.page.drawText(opt, {
        x: x + 14,
        y: state.y - 10,
        size: 9,
        font,
        color: TEXT,
      });
      x += font.widthOfTextAtSize(opt, 9) + 36;
    }
    state.y -= 18;
  }

  function drawLabeledCheckboxes(label, options) {
    ensureSpace(30);
    state.page.drawText(label, {
      x: MARGIN_X,
      y: state.y - 10,
      size: 9,
      font: fontBold,
      color: TEXT,
    });
    state.y -= 16;
    drawCheckboxRow(options);
  }

  function drawYesNo(label) {
    const lines = wrapLines(font, label, 9, CONTENT_WIDTH);
    ensureSpace(lines.length * 11 + 22);
    for (const line of lines) {
      state.page.drawText(line, {
        x: MARGIN_X,
        y: state.y - 10,
        size: 9,
        font: fontBold,
        color: TEXT,
      });
      state.y -= 11;
    }
    state.y -= 2;
    drawCheckboxRow(["Yes", "No"]);
  }

  const api = {
    drawHeader,
    drawNote,
    drawSection,
    drawLineField,
    drawTwoColFields,
    drawWritingBox,
    drawCheckbox,
    drawCheckboxRow,
    drawLabeledCheckboxes,
    drawYesNo,
    ensureSpace,
    finish() {
      if (state.page) drawFooter(state.page, state.pageNumber);
      return pdf;
    },
    get pageCount() {
      return state.pageNumber;
    },
  };

  drawHeader();
  await buildBody(api);
  const doc = api.finish();
  return { bytes: await doc.save(), pages: api.pageCount };
}

async function buildNonDot(api) {
  api.drawNote(
    "BLANK APPLICATION — Print, complete by hand, and return to Four Elements Oilfield Services. DO NOT use this form for CDL / DOT driver positions."
  );

  api.drawSection("1. Applicant Information");
  api.drawTwoColFields("First Name *", "Last Name *");
  api.drawTwoColFields("Email Address *", "Phone Number *");
  api.drawLineField("Street Address *");
  api.drawLineField("Street Address Line 2");
  api.drawTwoColFields("City *", "State / Province *");
  api.drawTwoColFields("Postal / Zip Code *", "Country");

  api.drawSection("2. Position");
  api.drawNote("Position Sought * — check one:");
  const positions = [
    "Safety Tech",
    "Rig Safety Tech",
    "Heavy Equipment Operator",
    "Construction Laborer",
    "HVAC Tech / Journeyman HVAC",
    "Electrical Tech / Journeyman Electrician",
    "Automation Tech",
    "Journeyman Plumber",
    "Diesel / Heavy Equipment Mechanic",
    "Safety or MSHA Trainer",
    "Office / Clerical",
  ];
  for (const p of positions) api.drawCheckbox(p);
  api.drawLineField("Referred to this position by / How did you hear about us? *");
  api.drawTwoColFields("Desired Pay Rate *", "Per Hour or Annually * (check one)");
  api.drawCheckboxRow(["Per Hour", "Annually"]);
  api.drawLineField("Available Start Date *");

  api.drawSection("3. Education & Qualifications");
  api.drawLineField("Highest Level of Education *");
  api.drawWritingBox(
    "Relevant Work Experience, Skills, Training and Qualifications *",
    6
  );

  api.drawSection("4. Employment History");
  api.drawWritingBox(
    "Current Employer * (name, position, dates, duties / contact info)",
    4
  );
  api.drawWritingBox("Previous Employer 1", 3);
  api.drawWritingBox("Previous Employer 2", 3);
  api.drawWritingBox("Previous Employer 3", 3);

  api.drawSection("5. References");
  api.drawWritingBox(
    "Personal / Professional Reference * (name, relationship, phone)",
    3
  );

  api.drawSection("6. Eligibility & Acknowledgments");
  api.drawCheckbox(
    "I am able to speak and understand English. Bilingual is preferred for all positions. *"
  );
  api.drawCheckbox(
    "I have a legal right to work in the United States. If selected, I understand I will have to complete an I-9 Form. *"
  );
  api.drawCheckbox(
    "If selected for the position, I understand I will have to successfully complete a pre-employment drug test and ongoing random drug screening. *"
  );
  api.drawCheckbox(
    "If selected for the position, I understand I may be required to complete a background check. *"
  );

  api.drawSection("7. Resume / Additional Information");
  api.drawNote(
    "Resume preferred but not required. If returning this paper application, attach a résumé (PDF or Word) if available. Do not attach SSN, driver’s license images, or medical card images."
  );
  api.drawWritingBox(
    "Additional Information or Cover Letter (Optional)",
    5
  );

  api.drawSection("8. Certification & Signature");
  api.drawCheckbox(
    "I agree to the terms and conditions of this job application and certify that the information provided is true and complete to the best of my knowledge. *"
  );
  api.drawLineField("Printed Name *", 20);
  api.drawWritingBox("Applicant Signature *", 3);
  api.drawLineField("Date *", 18);
  api.drawNote(
    "Return completed applications to: 4 Elements Oilfield Services LLC, 1400 W. Derrick Rd., Carlsbad, NM 88220 · (575) 941-3311"
  );
}

async function buildDotCdl(api) {
  api.drawNote(
    "BLANK APPLICATION — Print, complete by hand, and return to Four Elements Oilfield Services. CDL / DOT driver positions only. Employing motor carrier: 4 Elements Oilfield Services LLC, 1400 W. Derrick Rd., Carlsbad, NM 88220 · (575) 941-3311"
  );

  api.drawSection("1. Applicant Information");
  api.drawTwoColFields("First Name *", "Middle Name");
  api.drawTwoColFields("Last Name *", "Suffix");
  api.drawTwoColFields("Email Address *", "Phone Number (Cell) *");
  api.drawTwoColFields("Date of Birth *", "Social Security Number *");
  api.drawLineField("Current Street Address *");
  api.drawLineField("Street Address Line 2");
  api.drawTwoColFields("City *", "State *");
  api.drawTwoColFields("Postal / Zip Code *", "Country");
  api.drawWritingBox(
    "Addresses for the previous 3 years * (street, city, state, zip, dates)",
    5
  );
  api.drawNote("Type of Application * — check one:");
  api.drawCheckbox("Driver (I drive the truck but do not own it)");
  api.drawCheckbox("Owner Operator (I drive AND own the truck)");
  api.drawNote("Position Applied For * — check one:");
  for (const p of [
    "Belly Dump Driver",
    "End Dump Driver",
    "Dump Truck Driver",
    "Heavy Haul Driver",
    "CDL Driver",
    "Owner Operator",
  ]) {
    api.drawCheckbox(p);
  }
  api.drawLineField("Date Available to Start *");
  api.drawLineField("How did you hear about this position?");

  api.drawSection("2. Driver License Information");
  api.drawNote(
    "List all licenses / permits held. Provide enough rows for your history (additional pages may be attached if needed)."
  );
  for (let i = 1; i <= 3; i++) {
    api.drawNote(`License ${i}`);
    api.drawTwoColFields("Issuing State / Authority *", "License Number *");
    api.drawTwoColFields("License Class / Type", "Endorsements");
    api.drawLineField("Expiration Date *");
  }

  api.drawSection("3. Driving Experience");
  api.drawLineField("Straight Truck (Years / From–To / Approx. miles)");
  api.drawLineField("Tractor / Semi-Trailer (Years / From–To / Approx. miles)");
  api.drawLineField("Tanker (Years / From–To / Approx. miles)");
  api.drawLineField("Other Trailer / Multiple Trailers (Years / From–To / Approx. miles)");
  api.drawLineField("Other Equipment (Type and experience)");
  api.drawWritingBox("Additional experience details *", 4);

  api.drawSection("4. Accident History (Previous 3 Years)");
  api.drawCheckbox(
    "I have had no motor vehicle accidents in the previous 3 years (NONE)."
  );
  api.drawNote(
    "If you have had accidents, complete the rows below (or attach additional pages)."
  );
  for (let i = 1; i <= 3; i++) {
    api.drawNote(`Accident ${i}`);
    api.drawTwoColFields("Date *", "Nature of accident *");
    api.drawTwoColFields("Fatalities *", "Injuries *");
    api.drawLineField("Hazardous materials / chemical spill");
  }

  api.drawSection("5. Traffic Convictions / Violations (Previous 3 Years)");
  api.drawCheckbox(
    "I have had no such convictions or forfeitures in the previous 3 years (NONE)."
  );
  for (let i = 1; i <= 3; i++) {
    api.drawNote(`Violation ${i}`);
    api.drawTwoColFields("Date *", "State *");
    api.drawLineField("Violation *");
    api.drawLineField("Penalty");
  }

  api.drawSection("6. License Denial / Suspension / Revocation");
  api.drawNote("Required under 49 CFR §391.21(b)(9).");
  api.drawYesNo(
    "Have you ever been denied a license, permit, or privilege to operate a motor vehicle? *"
  );
  api.drawWritingBox("If Yes, explain denial (facts and circumstances)", 3);
  api.drawYesNo(
    "Has any license, permit, or privilege ever been suspended or revoked? *"
  );
  api.drawWritingBox(
    "If Yes, explain suspension or revocation (facts and circumstances)",
    3
  );

  api.drawSection("7. Employment History");
  api.drawNote(
    "Per 49 CFR §391.21(b)(10)–(11): list all employers for the previous 3 years. For CDL applicants, also list employers during the additional prior 7 years for which you operated a commercial motor vehicle (10 years total CMV employment history where applicable). Explain any employment gaps longer than one month. Start with your current or most recent employer."
  );
  for (let i = 1; i <= 5; i++) {
    api.drawNote(`Employer ${i}`);
    api.drawTwoColFields("Employer Name *", "Phone");
    api.drawLineField("Address *");
    api.drawLineField("Position Held *");
    api.drawTwoColFields("From (Month/Year) *", "To (Month/Year) *");
    api.drawLineField("Reason for Leaving *");
    api.drawYesNo("Did you operate a CMV for this employer? *");
    api.drawYesNo("Subject to FMCSRs while employed here?");
    api.drawYesNo(
      "Safety-sensitive DOT job subject to alcohol/controlled substances testing (49 CFR Part 40)?"
    );
  }
  api.drawWritingBox(
    "Explain any employment gaps (over one month) * — If none, write “None.”",
    3
  );

  api.drawSection("8. Work Authorization / Eligibility");
  api.drawCheckbox(
    "I am able to speak and understand English. Bilingual is preferred for all positions. *"
  );
  api.drawCheckbox(
    "I have a legal right to work in the United States. If selected, I understand I will have to complete an I-9 Form. *"
  );
  api.drawCheckbox(
    "If selected for the position, I understand I will have to successfully complete a pre-employment drug test and ongoing random drug screening as required for DOT-regulated positions. *"
  );

  api.drawSection("9. Safety Performance History Notice & Driver Rights");
  api.drawNote(
    "Per 49 CFR §391.21(d): Information you provide about your previous employers may be used, and your previous employers will be contacted, for the purpose of investigating your safety performance history information as required by 49 CFR §391.23(d) and (e)."
  );
  api.drawNote(
    "Per 49 CFR §391.23(i), you have the following rights regarding investigative information provided to the prospective employer: (1) The right to review information provided by previous employers; (2) The right to have errors in the information corrected by the previous employer and for that previous employer to re-send the corrected information to the prospective employer; (3) The right to have a rebuttal statement attached to the alleged erroneous information, if the previous employer and the driver cannot agree on the accuracy of the information."
  );
  api.drawCheckbox(
    "I have read and understand the safety performance history investigation notice and driver due-process rights stated above. *"
  );
  api.drawNote(
    "Separate FMCSA Clearinghouse, MVR, PSP, or Part 40 drug/alcohol release authorizations (if used by Four Elements) are not collected with invented wording on this form and may be completed through the company’s approved compliance process."
  );

  api.drawSection("10. Resume / Additional Information");
  api.drawNote(
    "Optional. If returning this paper application, attach a résumé if available. Do not attach Social Security card, driver’s license images, or medical-card images."
  );
  api.drawWritingBox("Additional Information (Optional)", 4);

  api.drawSection("11. Certification & Signature");
  api.drawNote(
    "Required certification (49 CFR §391.21(b)(12)): “This certifies that this application was completed by me, and that all entries on it and information in it are true and complete to the best of my knowledge.”"
  );
  api.drawCheckbox(
    "I certify that this application was completed by me, and that all entries on it and information in it are true and complete to the best of my knowledge. *"
  );
  api.drawTwoColFields("Printed Name *", "Date *", 20);
  api.drawWritingBox("Applicant Signature *", 4);
  api.drawNote(
    "Return completed applications to: 4 Elements Oilfield Services LLC, 1400 W. Derrick Rd., Carlsbad, NM 88220 · (575) 941-3311"
  );
}

mkdirSync(outDir, { recursive: true });

const nonDot = await createBlankPdf({
  title: "NON-DOT EMPLOYMENT APPLICATION",
  subtitle: "Blank printable application — complete by hand",
  buildBody: buildNonDot,
});
const nonDotPath = join(
  outDir,
  "Four-Elements-Non-DOT-Employment-Application-Blank.pdf"
);
writeFileSync(nonDotPath, nonDot.bytes);

const dot = await createBlankPdf({
  title: "DOT/CDL DRIVER EMPLOYMENT APPLICATION",
  subtitle: "Blank printable application — complete by hand",
  buildBody: buildDotCdl,
});
const dotPath = join(
  outDir,
  "Four-Elements-DOT-CDL-Driver-Employment-Application-Blank.pdf"
);
writeFileSync(dotPath, dot.bytes);

console.log(
  JSON.stringify(
    {
      nonDot: { path: nonDotPath, bytes: nonDot.bytes.length, pages: nonDot.pages },
      dotCdl: { path: dotPath, bytes: dot.bytes.length, pages: dot.pages },
      logo: "images/logo-hero-mark.png",
    },
    null,
    2
  )
);
