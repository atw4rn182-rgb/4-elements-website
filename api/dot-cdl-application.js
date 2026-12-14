/**
 * DOT/CDL driver employment application intake (Vercel Edge).
 * Secrets stay in environment variables — never returned to the browser.
 *
 * Required env (Vercel Production):
 *   RESEND_API_KEY
 *   APPLICATION_FROM_EMAIL
 *   APPLICATION_TO_EMAIL    (defaults to leeann.terrazas@4elementsoilfield.com)
 *
 * Content baseline: 49 CFR §391.21 (+ §391.23(i) rights notice).
 */

export const config = {
  runtime: "edge",
};

const DEFAULT_TO = "leeann.terrazas@4elementsoilfield.com";
const MAX_RESUME_BYTES = 3 * 1024 * 1024;
const ALLOWED_RESUME_TYPES = new Set([
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
]);
const ALLOWED_RESUME_EXT = new Set([".pdf", ".doc", ".docx"]);
const MIN_FORM_MS = 3000;
const MAX_TEXT = {
  short: 200,
  medium: 500,
  long: 8000,
  signature: 900000,
  json: 200000,
};

const POSITIONS = new Set([
  "Belly Dump Driver",
  "End Dump Driver",
  "Dump Truck Driver",
  "Heavy Haul Driver",
  "CDL Driver",
  "Owner Operator",
]);

const APP_TYPES = new Set(["Driver", "Owner Operator"]);
const YES_NO = new Set(["Yes", "No"]);

function json(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

function clean(value, max) {
  return String(value ?? "")
    .replace(/\0/g, "")
    .replace(/\r\n/g, "\n")
    .trim()
    .slice(0, max);
}

function isEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function row(label, value) {
  const display = value ? escapeHtml(value) : "—";
  return `<tr><th style="text-align:left;padding:8px 12px;border-bottom:1px solid #ddd;vertical-align:top;width:32%;">${escapeHtml(
    label
  )}</th><td style="padding:8px 12px;border-bottom:1px solid #ddd;white-space:pre-wrap;">${display}</td></tr>`;
}

function extOf(name) {
  const m = String(name || "")
    .toLowerCase()
    .match(/(\.[a-z0-9]+)$/);
  return m ? m[1] : "";
}

function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function parseJsonArray(raw, maxItems) {
  try {
    const parsed = JSON.parse(String(raw || "[]"));
    if (!Array.isArray(parsed)) return null;
    if (parsed.length > maxItems) return null;
    return parsed;
  } catch {
    return null;
  }
}

function normalizeSsn(value) {
  const digits = String(value || "").replace(/\D/g, "");
  if (digits.length !== 9) return "";
  return `${digits.slice(0, 3)}-${digits.slice(3, 5)}-${digits.slice(5)}`;
}

function formatList(items, formatter) {
  if (!items.length) return "NONE";
  return items.map((item, i) => formatter(item, i)).join("\n\n");
}

export default async function handler(request) {
  if (request.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: {
        Allow: "POST, OPTIONS",
        "Cache-Control": "no-store",
      },
    });
  }

  if (request.method !== "POST") {
    return json(405, { ok: false, error: "Method not allowed." });
  }

  let form;
  try {
    form = await request.formData();
  } catch {
    return json(400, { ok: false, error: "Invalid form submission." });
  }

  const honeypot = clean(form.get("company_website"), 200);
  if (honeypot) {
    return json(200, { ok: true });
  }

  const startedAt = Number(form.get("form_started_at") || 0);
  if (!Number.isFinite(startedAt) || Date.now() - startedAt < MIN_FORM_MS) {
    return json(400, {
      ok: false,
      error: "Please take a moment to complete the application, then try again.",
    });
  }

  const firstName = clean(form.get("first_name"), MAX_TEXT.short);
  const middleName = clean(form.get("middle_name"), MAX_TEXT.short);
  const lastName = clean(form.get("last_name"), MAX_TEXT.short);
  const suffix = clean(form.get("suffix"), 40);
  const email = clean(form.get("email"), MAX_TEXT.short).toLowerCase();
  const phone = clean(form.get("phone"), 40);
  const dateOfBirth = clean(form.get("date_of_birth"), 40);
  const ssn = normalizeSsn(form.get("ssn"));
  const street = clean(form.get("street"), MAX_TEXT.medium);
  const street2 = clean(form.get("street2"), MAX_TEXT.medium);
  const city = clean(form.get("city"), MAX_TEXT.short);
  const state = clean(form.get("state"), MAX_TEXT.short);
  const postal = clean(form.get("postal"), 32);
  const country = clean(form.get("country"), MAX_TEXT.short) || "United States";
  const previousAddresses = clean(form.get("previous_addresses"), MAX_TEXT.long);
  const applicationType = clean(form.get("application_type"), 80);
  const position = clean(form.get("position"), MAX_TEXT.medium);
  const startDate = clean(form.get("start_date"), 40);
  const referral = clean(form.get("referral"), MAX_TEXT.medium);
  const expStraight = clean(form.get("exp_straight_truck"), MAX_TEXT.medium);
  const expTractor = clean(form.get("exp_tractor_semi"), MAX_TEXT.medium);
  const expTanker = clean(form.get("exp_tanker"), MAX_TEXT.medium);
  const expOtherTrailer = clean(form.get("exp_other_trailer"), MAX_TEXT.medium);
  const expOtherEquip = clean(form.get("exp_other_equipment"), MAX_TEXT.medium);
  const expSummary = clean(form.get("exp_summary"), MAX_TEXT.long);
  const employmentGaps = clean(form.get("employment_gaps"), MAX_TEXT.long);
  const additionalInfo = clean(form.get("additional_info"), MAX_TEXT.long);
  const signatureData = clean(form.get("signature_data"), MAX_TEXT.signature);
  const printedName = clean(form.get("printed_name"), MAX_TEXT.medium);
  const signatureDate = clean(form.get("signature_date"), 40);

  const accidentsNone = form.get("accidents_none") === "yes";
  const violationsNone = form.get("violations_none") === "yes";
  const licenseDenied = clean(form.get("license_denied"), 10).toLowerCase();
  const licenseDeniedDetails = clean(form.get("license_denied_details"), MAX_TEXT.long);
  const licenseSuspended = clean(form.get("license_suspended"), 10).toLowerCase();
  const licenseSuspendedDetails = clean(
    form.get("license_suspended_details"),
    MAX_TEXT.long
  );

  const ackEnglish = form.get("ack_english") === "yes";
  const ackWorkAuth = form.get("ack_work_auth") === "yes";
  const ackDrugTest = form.get("ack_drug_test") === "yes";
  const ackSafetyHistory = form.get("ack_safety_history") === "yes";
  const ackCertify = form.get("ack_certify") === "yes";

  const licensesRaw = clean(form.get("licenses_json"), MAX_TEXT.json);
  const accidentsRaw = clean(form.get("accidents_json"), MAX_TEXT.json);
  const violationsRaw = clean(form.get("violations_json"), MAX_TEXT.json);
  const employersRaw = clean(form.get("employment_history_json"), MAX_TEXT.json);

  const licensesParsed = parseJsonArray(licensesRaw, 6);
  const accidentsParsed = parseJsonArray(accidentsRaw, 12);
  const violationsParsed = parseJsonArray(violationsRaw, 12);
  const employersParsed = parseJsonArray(employersRaw, 20);

  const missing = [];
  if (!firstName) missing.push("First name");
  if (!lastName) missing.push("Last name");
  if (!email || !isEmail(email)) missing.push("Valid email");
  if (!phone) missing.push("Phone");
  if (!dateOfBirth) missing.push("Date of birth");
  if (!ssn) missing.push("Social Security Number");
  if (!street || !city || !state || !postal) missing.push("Current address");
  if (!previousAddresses) missing.push("3-year residence history");
  if (!applicationType || !APP_TYPES.has(applicationType)) missing.push("Application type");
  if (!position || !POSITIONS.has(position)) missing.push("Position");
  if (!startDate) missing.push("Date available");
  if (!expSummary) missing.push("Driving experience summary");
  if (!employmentGaps) missing.push("Employment gaps explanation");
  if (!ackEnglish) missing.push("English acknowledgment");
  if (!ackWorkAuth) missing.push("Work authorization acknowledgment");
  if (!ackDrugTest) missing.push("Drug testing acknowledgment");
  if (!ackSafetyHistory) missing.push("Safety history notice acknowledgment");
  if (!ackCertify) missing.push("Certification");
  if (!printedName) missing.push("Printed name");
  if (!signatureDate) missing.push("Signature date");
  if (!signatureData.startsWith("data:image/png;base64,")) missing.push("Signature");

  if (licenseDenied !== "yes" && licenseDenied !== "no") {
    missing.push("License denial question");
  }
  if (licenseDenied === "yes" && !licenseDeniedDetails) {
    missing.push("License denial explanation");
  }
  if (licenseSuspended !== "yes" && licenseSuspended !== "no") {
    missing.push("License suspension/revocation question");
  }
  if (licenseSuspended === "yes" && !licenseSuspendedDetails) {
    missing.push("License suspension/revocation explanation");
  }

  if (!licensesParsed || !licensesParsed.length) {
    missing.push("Driver license information");
  } else {
    const badLicense = licensesParsed.some((L) => {
      const stateL = clean(L?.state, 80);
      const number = clean(L?.number, 80);
      const expiration = clean(L?.expiration, 40);
      return !stateL || !number || !expiration;
    });
    if (badLicense) missing.push("Complete license entries");
  }

  if (!accidentsNone) {
    if (!accidentsParsed || !accidentsParsed.length) {
      missing.push("Accident history (or NONE)");
    } else {
      const bad = accidentsParsed.some((A) => {
        return (
          !clean(A?.date, 40) ||
          !clean(A?.nature, 500) ||
          !clean(A?.fatalities, 80) ||
          !clean(A?.injuries, 80)
        );
      });
      if (bad) missing.push("Complete accident entries");
    }
  }

  if (!violationsNone) {
    if (!violationsParsed || !violationsParsed.length) {
      missing.push("Traffic violation history (or NONE)");
    } else {
      const bad = violationsParsed.some((V) => {
        return !clean(V?.date, 40) || !clean(V?.violation, 500) || !clean(V?.state, 80);
      });
      if (bad) missing.push("Complete violation entries");
    }
  }

  if (!employersParsed || !employersParsed.length) {
    missing.push("Employment history");
  } else {
    const badEmp = employersParsed.some((E) => {
      return (
        !clean(E?.name, 200) ||
        !clean(E?.address, 500) ||
        !clean(E?.position, 200) ||
        !clean(E?.from, 40) ||
        !clean(E?.to, 40) ||
        !clean(E?.reason, 500) ||
        !YES_NO.has(clean(E?.operated_cmv, 10))
      );
    });
    if (badEmp) missing.push("Complete employer entries");
  }

  if (missing.length) {
    return json(400, {
      ok: false,
      error: "Please complete all required fields: " + missing.join(", ") + ".",
    });
  }

  const licenses = licensesParsed.map((L) => ({
    state: clean(L.state, 80),
    number: clean(L.number, 80),
    class_type: clean(L.class_type, 80),
    endorsements: clean(L.endorsements, 200),
    expiration: clean(L.expiration, 40),
  }));

  const accidents = accidentsNone
    ? []
    : accidentsParsed.map((A) => ({
        date: clean(A.date, 40),
        nature: clean(A.nature, 500),
        fatalities: clean(A.fatalities, 80),
        injuries: clean(A.injuries, 80),
        hazmat: clean(A.hazmat, 200),
      }));

  const violations = violationsNone
    ? []
    : violationsParsed.map((V) => ({
        date: clean(V.date, 40),
        violation: clean(V.violation, 500),
        state: clean(V.state, 80),
        penalty: clean(V.penalty, 200),
      }));

  const employers = employersParsed.map((E) => ({
    name: clean(E.name, 200),
    phone: clean(E.phone, 40),
    address: clean(E.address, 500),
    position: clean(E.position, 200),
    from: clean(E.from, 40),
    to: clean(E.to, 40),
    reason: clean(E.reason, 500),
    operated_cmv: clean(E.operated_cmv, 10),
    subject_fmcsr: clean(E.subject_fmcsr, 10),
    safety_sensitive: clean(E.safety_sensitive, 10),
  }));

  const resume = form.get("resume");
  let resumeMeta = null;
  if (resume && typeof resume === "object" && typeof resume.arrayBuffer === "function") {
    const name = clean(resume.name || "resume", 180);
    const type = String(resume.type || "");
    const size = Number(resume.size || 0);
    const ext = extOf(name);

    if (size > 0) {
      if (size > MAX_RESUME_BYTES) {
        return json(400, { ok: false, error: "Resume must be 3 MB or smaller." });
      }
      if (!ALLOWED_RESUME_EXT.has(ext)) {
        return json(400, {
          ok: false,
          error: "Resume must be a PDF or Word document (.pdf, .doc, .docx).",
        });
      }
      if (
        type &&
        type !== "application/octet-stream" &&
        !ALLOWED_RESUME_TYPES.has(type)
      ) {
        return json(400, {
          ok: false,
          error: "Resume must be a PDF or Word document (.pdf, .doc, .docx).",
        });
      }
      resumeMeta = { name, ext, file: resume };
    }
  }

  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    return json(503, {
      ok: false,
      error:
        "Application email delivery is not configured yet. Please try again later or contact the office.",
      code: "EMAIL_NOT_CONFIGURED",
    });
  }

  const attachments = [];
  if (resumeMeta) {
    const bytes = await resumeMeta.file.arrayBuffer();
    attachments.push({
      filename:
        resumeMeta.name.replace(/[^\w.\- ()]+/g, "_").slice(0, 120) ||
        `resume${resumeMeta.ext}`,
      content: arrayBufferToBase64(bytes),
    });
  }

  try {
    const b64 = signatureData.replace(/^data:image\/png;base64,/, "");
    attachments.push({
      filename: `signature-${firstName}-${lastName}.png`.replace(/\s+/g, "-"),
      content: b64,
    });
  } catch {
    return json(400, { ok: false, error: "Invalid signature data." });
  }

  const fullName = [firstName, middleName, lastName, suffix].filter(Boolean).join(" ");
  const addressLine = [street, street2, `${city}, ${state} ${postal}`, country]
    .filter(Boolean)
    .join("\n");

  const licensesText = formatList(
    licenses,
    (L, i) =>
      `License ${i + 1}:\nState/Authority: ${L.state}\nNumber: ${L.number}\nClass/Type: ${
        L.class_type || "—"
      }\nEndorsements: ${L.endorsements || "—"}\nExpiration: ${L.expiration}`
  );

  const accidentsText = accidentsNone
    ? "NONE"
    : formatList(
        accidents,
        (A, i) =>
          `Accident ${i + 1}:\nDate: ${A.date}\nNature: ${A.nature}\nFatalities: ${
            A.fatalities
          }\nInjuries: ${A.injuries}\nHazmat/chemical spill: ${A.hazmat || "—"}`
      );

  const violationsText = violationsNone
    ? "NONE"
    : formatList(
        violations,
        (V, i) =>
          `Violation ${i + 1}:\nDate: ${V.date}\nViolation: ${V.violation}\nState: ${
            V.state
          }\nPenalty: ${V.penalty || "—"}`
      );

  const employersText = formatList(
    employers,
    (E, i) =>
      `Employer ${i + 1}:\nName: ${E.name}\nPhone: ${E.phone || "—"}\nAddress: ${
        E.address
      }\nPosition: ${E.position}\nFrom: ${E.from}\nTo: ${E.to}\nReason for leaving: ${
        E.reason
      }\nOperated CMV: ${E.operated_cmv}\nSubject to FMCSRs: ${
        E.subject_fmcsr || "—"
      }\nSafety-sensitive / Part 40: ${E.safety_sensitive || "—"}`
  );

  const experienceText = [
    `Straight truck: ${expStraight || "—"}`,
    `Tractor/semi-trailer: ${expTractor || "—"}`,
    `Tanker: ${expTanker || "—"}`,
    `Other/multiple trailers: ${expOtherTrailer || "—"}`,
    `Other equipment: ${expOtherEquip || "—"}`,
    "",
    expSummary,
  ].join("\n");

  const licenseActionText = [
    `Denied license/permit/privilege: ${licenseDenied === "yes" ? "Yes" : "No"}`,
    licenseDenied === "yes" ? `Details: ${licenseDeniedDetails}` : "",
    `Suspended or revoked: ${licenseSuspended === "yes" ? "Yes" : "No"}`,
    licenseSuspended === "yes" ? `Details: ${licenseSuspendedDetails}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  const subject = `New DOT/CDL Application — ${fullName} — ${position}`;
  const html = `
    <div style="font-family:Arial,sans-serif;font-size:14px;color:#122;line-height:1.45;">
      <h2 style="margin:0 0 8px;">FOUR ELEMENTS DOT/CDL DRIVER EMPLOYMENT APPLICATION</h2>
      <p style="margin:0 0 16px;color:#444;">Submitted via 4elementsoilfieldservices.com</p>
      <p style="margin:0 0 16px;padding:10px 12px;background:#eef5ff;border-left:4px solid #0A2540;">
        <strong>Note:</strong> This is a DOT/CDL driver application (49 CFR §391.21). Contains sensitive PII including SSN and date of birth — handle accordingly.
      </p>
      <table style="border-collapse:collapse;width:100%;max-width:800px;">
        ${row("Applicant", fullName)}
        ${row("Email", email)}
        ${row("Phone", phone)}
        ${row("Date of birth", dateOfBirth)}
        ${row("Social Security Number", ssn)}
        ${row("Current address", addressLine)}
        ${row("Addresses (previous 3 years)", previousAddresses)}
        ${row("Application type", applicationType)}
        ${row("Position applied for", position)}
        ${row("Date available", startDate)}
        ${row("How heard about position", referral)}
        ${row("Driver licenses", licensesText)}
        ${row("Driving experience", experienceText)}
        ${row("Accidents (3 years)", accidentsText)}
        ${row("Traffic convictions/violations (3 years)", violationsText)}
        ${row("License denial / suspension / revocation", licenseActionText)}
        ${row("Employment history", employersText)}
        ${row("Employment gaps", employmentGaps)}
        ${row("Additional information", additionalInfo)}
        ${row("English acknowledgment", "Yes")}
        ${row("Work authorization / I-9 acknowledgment", "Yes")}
        ${row("DOT drug testing acknowledgment", "Yes")}
        ${row("Safety performance history notice & rights", "Acknowledged")}
        ${row("§391.21(b)(12) certification", "Yes")}
        ${row("Printed name", printedName)}
        ${row("Signature date", signatureDate)}
        ${row(
          "Resume attached",
          attachments.some((a) => !a.filename.startsWith("signature-")) ? "Yes" : "No (optional)"
        )}
      </table>
      <p style="margin-top:18px;color:#666;font-size:12px;">Signature image is attached. Applicant IP is not included in this email.</p>
    </div>
  `;

  const text = [
    "FOUR ELEMENTS DOT/CDL DRIVER EMPLOYMENT APPLICATION",
    "",
    `Applicant: ${fullName}`,
    `Email: ${email}`,
    `Phone: ${phone}`,
    `DOB: ${dateOfBirth}`,
    `SSN: ${ssn}`,
    `Address: ${addressLine.replace(/\n/g, ", ")}`,
    "",
    "Previous addresses (3 years):",
    previousAddresses,
    "",
    `Application type: ${applicationType}`,
    `Position: ${position}`,
    `Date available: ${startDate}`,
    `Referral: ${referral || "—"}`,
    "",
    "LICENSES",
    licensesText,
    "",
    "EXPERIENCE",
    experienceText,
    "",
    "ACCIDENTS",
    accidentsText,
    "",
    "VIOLATIONS",
    violationsText,
    "",
    "LICENSE ACTIONS",
    licenseActionText,
    "",
    "EMPLOYMENT HISTORY",
    employersText,
    "",
    "EMPLOYMENT GAPS",
    employmentGaps,
    "",
    "ADDITIONAL",
    additionalInfo || "—",
    "",
    "Acknowledgments: English=Yes; Work auth=Yes; Drug test=Yes; Safety history notice=Yes; Certify=Yes",
    `Printed name: ${printedName}`,
    `Signature date: ${signatureDate}`,
  ].join("\n");

  const toEmail = clean(process.env.APPLICATION_TO_EMAIL, 200) || DEFAULT_TO;
  const fromEmail =
    clean(process.env.APPLICATION_FROM_EMAIL, 200) ||
    "Four Elements Careers <onboarding@resend.dev>";

  const payload = {
    from: fromEmail,
    to: [toEmail],
    reply_to: email,
    subject,
    html,
    text,
    attachments,
  };

  let resendRes;
  try {
    resendRes = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });
  } catch {
    return json(502, {
      ok: false,
      error: "Unable to reach the email service. Please try again shortly.",
    });
  }

  if (!resendRes.ok) {
    return json(502, {
      ok: false,
      error:
        "We could not deliver your application right now. Please try again or contact the office at (575) 941-3311.",
      code: "EMAIL_DELIVERY_FAILED",
    });
  }

  return json(200, {
    ok: true,
    message:
      "Your DOT/CDL application was submitted successfully. Thank you for applying to Four Elements Oilfield Services.",
  });
}
