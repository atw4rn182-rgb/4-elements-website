/**
 * Local preview only — writes sample email HTML + completed-application PDFs to _review.
 * Does not call Resend or change Production.
 */
import { writeFileSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  buildApplicationEmailHtml,
  buildApplicationEmailText,
} from "../api/_lib/email-format.js";
import { buildApplicationPdf } from "../api/_lib/application-pdf.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const outDir = join(__dirname, "..", "_review");
mkdirSync(outDir, { recursive: true });

const TINY_PNG_B64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mNk+M9Qz0AEYBxVSF+FABJADveWkH6aAAAAAElFTkSuQmCC";
const SIGNATURE = `data:image/png;base64,${TINY_PNG_B64}`;

const nonDotSections = [
  {
    title: "APPLICANT INFORMATION",
    rows: [
      { label: "First Name", value: "Preview" },
      { label: "Last Name", value: "Applicant" },
      { label: "Email", value: "preview@example.com" },
      { label: "Phone", value: "575-555-0100" },
      { label: "Full Address", value: "1400 W Derrick Rd\nCarlsbad, NM 88220" },
    ],
  },
  {
    title: "POSITION",
    rows: [
      { label: "Position Sought", value: "Office / Clerical" },
      { label: "Desired Pay", value: "25 (Per Hour)" },
    ],
  },
  {
    title: "EMPLOYMENT HISTORY",
    rows: [{ label: "Current Employer", value: "Example Co — 2022–Present" }],
  },
  {
    title: "ACKNOWLEDGMENTS",
    rows: [{ label: "Work authorization", value: "Yes" }],
  },
  {
    title: "CERTIFICATION & SIGNATURE",
    rows: [
      { label: "Printed Name", value: "Preview Applicant" },
      { label: "Date", value: "December 14, 2026" },
    ],
  },
];

const dotSections = [
  {
    title: "APPLICANT INFORMATION",
    rows: [
      { label: "Full Legal Name", value: "Preview Driver" },
      { label: "SSN", value: "000-00-0001" },
      { label: "Date of Birth", value: "1990-01-01" },
      {
        label: "Addresses for previous 3 years",
        value: "1400 W Derrick Rd, Carlsbad, NM — 2023–Present",
      },
    ],
  },
  {
    title: "DRIVER LICENSE INFORMATION",
    rows: [
      { label: "License 1 — State/Authority", value: "NM" },
      { label: "License 1 — Number", value: "TEST-DL-00000" },
      { label: "License 1 — Expiration", value: "2030-01-01" },
    ],
  },
  {
    title: "DRIVING EXPERIENCE",
    rows: [{ label: "Tractor / Semi-Trailer", value: "5 years" }],
  },
  {
    title: "ACCIDENT HISTORY",
    rows: [{ label: "Accident history (previous 3 years)", value: "NONE" }],
  },
  {
    title: "TRAFFIC VIOLATIONS",
    rows: [
      { label: "Traffic convictions/violations (previous 3 years)", value: "NONE" },
    ],
  },
  {
    title: "EMPLOYMENT HISTORY",
    rows: [
      { label: "Employer 1 — Name", value: "Sample Carrier" },
      { label: "Employer 1 — Operated CMV", value: "Yes" },
      { label: "Employer 1 — Subject to FMCSRs", value: "Yes" },
      {
        label: "Employer 1 — Safety-sensitive / Part 40",
        value: "Yes",
      },
      { label: "Employment gaps", value: "None" },
    ],
  },
  {
    title: "CERTIFICATION & SIGNATURE",
    rows: [
      { label: "Printed Name", value: "Preview Driver" },
      { label: "Date", value: "2026-12-14" },
    ],
  },
];

const nonHtml = buildApplicationEmailHtml({
  kind: "non-dot",
  summary: {
    applicant: "Preview Applicant",
    position: "Office / Clerical",
    phone: "575-555-0100",
    email: "preview@example.com",
    date: "December 14, 2026",
  },
  note: "This is a Non-DOT / Non-CDL application. Do not use for CDL driver hiring.",
  sections: nonDotSections,
});
const dotHtml = buildApplicationEmailHtml({
  kind: "dot-cdl",
  summary: {
    applicant: "Preview Driver",
    position: "Belly Dump Driver",
    phone: "575-555-0103",
    email: "preview.driver@example.com",
    date: "December 14, 2026",
  },
  note: "DOT/CDL preview only.",
  sections: dotSections,
});

writeFileSync(join(outDir, "preview-non-dot-application-email.html"), nonHtml);
writeFileSync(join(outDir, "preview-dot-cdl-application-email.html"), dotHtml);
writeFileSync(
  join(outDir, "preview-non-dot-application-email.txt"),
  buildApplicationEmailText({
    kind: "non-dot",
    summary: {
      applicant: "Preview Applicant",
      position: "Office / Clerical",
      phone: "575-555-0100",
      email: "preview@example.com",
      date: "December 14, 2026",
    },
    sections: nonDotSections,
  })
);

const nonPdf = await buildApplicationPdf({
  kind: "non-dot",
  applicantName: "Preview Applicant",
  position: "Office / Clerical",
  applicationDate: "December 14, 2026",
  sections: nonDotSections,
  signaturePngBase64: SIGNATURE,
  printedName: "Preview Applicant",
  signatureDate: "December 14, 2026",
});
const dotPdf = await buildApplicationPdf({
  kind: "dot-cdl",
  applicantName: "Preview Driver",
  position: "Belly Dump Driver",
  applicationDate: "December 14, 2026",
  sections: [
    ...dotSections,
    // Extra long content to exercise multi-page wrapping
    {
      title: "ADDITIONAL LONG CONTENT",
      rows: [
        {
          label: "Long narrative",
          value: Array(40)
            .fill(
              "This is a long wrapping paragraph used to verify multi-page pagination and text wrapping in the completed DOT/CDL application PDF."
            )
            .join(" "),
        },
      ],
    },
  ],
  signaturePngBase64: SIGNATURE,
  printedName: "Preview Driver",
  signatureDate: "2026-12-14",
});

writeFileSync(join(outDir, "Four-Elements-Non-DOT-Application-Preview-Applicant.pdf"), nonPdf);
writeFileSync(join(outDir, "Four-Elements-DOT-CDL-Application-Preview-Driver.pdf"), dotPdf);

console.log("Wrote preview HTML + PDF files to _review/");
console.log("Non-DOT PDF bytes:", nonPdf.length, "magic:", nonPdf.subarray(0, 4).toString());
console.log("DOT PDF bytes:", dotPdf.length, "magic:", dotPdf.subarray(0, 4).toString());
