/**
 * Non-DOT employment application intake (Vercel Edge).
 * Secrets stay in environment variables — never returned to the browser.
 *
 * Required env (Vercel Production):
 *   RESEND_API_KEY
 *   APPLICATION_FROM_EMAIL  (verified Resend sender, e.g. applications@4elementsoilfieldservices.com)
 *   APPLICATION_TO_EMAIL    (defaults to leeann.terrazas@4elementsoilfield.com)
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
  long: 5000,
  signature: 900000,
};

const POSITIONS = new Set([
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
]);

const PAY_TYPES = new Set(["Per Hour", "Annually"]);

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

  // Honeypot — bots fill hidden fields; humans should leave blank.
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
  const lastName = clean(form.get("last_name"), MAX_TEXT.short);
  const email = clean(form.get("email"), MAX_TEXT.short).toLowerCase();
  const phone = clean(form.get("phone"), 40);
  const street = clean(form.get("street"), MAX_TEXT.medium);
  const street2 = clean(form.get("street2"), MAX_TEXT.medium);
  const city = clean(form.get("city"), MAX_TEXT.short);
  const state = clean(form.get("state"), MAX_TEXT.short);
  const postal = clean(form.get("postal"), 32);
  const country = clean(form.get("country"), MAX_TEXT.short) || "United States";
  const position = clean(form.get("position"), MAX_TEXT.medium);
  const referral = clean(form.get("referral"), MAX_TEXT.medium);
  const desiredPay = clean(form.get("desired_pay"), 80);
  const payType = clean(form.get("pay_type"), 40);
  const startDate = clean(form.get("start_date"), 40);
  const education = clean(form.get("education"), MAX_TEXT.medium);
  const qualifications = clean(form.get("qualifications"), MAX_TEXT.long);
  const employerCurrent = clean(form.get("employer_current"), MAX_TEXT.long);
  const employerPrev1 = clean(form.get("employer_prev1"), MAX_TEXT.long);
  const employerPrev2 = clean(form.get("employer_prev2"), MAX_TEXT.long);
  const employerPrev3 = clean(form.get("employer_prev3"), MAX_TEXT.long);
  const referenceInfo = clean(form.get("reference_info"), MAX_TEXT.long);
  const additionalInfo = clean(form.get("additional_info"), MAX_TEXT.long);
  const signatureData = clean(form.get("signature_data"), MAX_TEXT.signature);
  const printedName = clean(form.get("printed_name"), MAX_TEXT.medium);

  const englishOk = form.get("ack_english") === "yes";
  const workAuth = form.get("ack_work_auth") === "yes";
  const drugTest = form.get("ack_drug_test") === "yes";
  const background = form.get("ack_background") === "yes";
  const terms = form.get("ack_terms") === "yes";

  const missing = [];
  if (!firstName) missing.push("First name");
  if (!lastName) missing.push("Last name");
  if (!email || !isEmail(email)) missing.push("Valid email");
  if (!phone) missing.push("Phone");
  if (!street || !city || !state || !postal) missing.push("Current address");
  if (!position || !POSITIONS.has(position)) missing.push("Position");
  if (!referral) missing.push("How you heard about the position");
  if (!desiredPay) missing.push("Desired pay");
  if (!payType || !PAY_TYPES.has(payType)) missing.push("Pay type");
  if (!startDate) missing.push("Available start date");
  if (!education) missing.push("Education");
  if (!qualifications) missing.push("Qualifications");
  if (!employerCurrent) missing.push("Current employer");
  if (!referenceInfo) missing.push("Reference");
  if (!englishOk) missing.push("English acknowledgment");
  if (!workAuth) missing.push("Work authorization acknowledgment");
  if (!drugTest) missing.push("Drug testing acknowledgment");
  if (!background) missing.push("Background check acknowledgment");
  if (!terms) missing.push("Application terms agreement");
  if (!printedName) missing.push("Printed name");
  if (!signatureData.startsWith("data:image/png;base64,")) {
    missing.push("Signature");
  }

  if (missing.length) {
    return json(400, {
      ok: false,
      error: "Please complete all required fields: " + missing.join(", ") + ".",
    });
  }

  const resume = form.get("resume");
  let resumeMeta = null;
  if (resume && typeof resume === "object" && typeof resume.arrayBuffer === "function") {
    const name = clean(resume.name || "resume", 180);
    const type = String(resume.type || "");
    const size = Number(resume.size || 0);
    const ext = extOf(name);

    if (size > 0) {
      if (size > MAX_RESUME_BYTES) {
        return json(400, {
          ok: false,
          error: "Resume must be 3 MB or smaller.",
        });
      }
      if (!ALLOWED_RESUME_EXT.has(ext)) {
        return json(400, {
          ok: false,
          error: "Resume must be a PDF or Word document (.pdf, .doc, .docx).",
        });
      }
      // Some browsers send an empty MIME type; allow when the extension is valid.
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

  // Signature PNG attachment
  try {
    const b64 = signatureData.replace(/^data:image\/png;base64,/, "");
    attachments.push({
      filename: `signature-${firstName}-${lastName}.png`.replace(/\s+/g, "-"),
      content: b64,
    });
  } catch {
    return json(400, { ok: false, error: "Invalid signature data." });
  }

  const fullName = `${firstName} ${lastName}`.trim();
  const addressLine = [street, street2, `${city}, ${state} ${postal}`, country]
    .filter(Boolean)
    .join("\n");

  const subject = `New Non-DOT Application — ${fullName} — ${position}`;
  const html = `
    <div style="font-family:Arial,sans-serif;font-size:14px;color:#122;line-height:1.45;">
      <h2 style="margin:0 0 8px;">FOUR ELEMENTS NON-DOT EMPLOYMENT APPLICATION</h2>
      <p style="margin:0 0 16px;color:#444;">Submitted via 4elementsoilfieldservices.com</p>
      <p style="margin:0 0 16px;padding:10px 12px;background:#fff4e8;border-left:4px solid #E36A2C;">
        <strong>Note:</strong> This is a Non-DOT / Non-CDL application. Do not use for CDL driver hiring.
      </p>
      <table style="border-collapse:collapse;width:100%;max-width:760px;">
        ${row("Applicant", fullName)}
        ${row("Email", email)}
        ${row("Phone", phone)}
        ${row("Address", addressLine)}
        ${row("Position sought", position)}
        ${row("How heard about position", referral)}
        ${row("Desired pay", `${desiredPay} (${payType})`)}
        ${row("Available start date", startDate)}
        ${row("Education", education)}
        ${row("Experience / skills / training", qualifications)}
        ${row("Current employer", employerCurrent)}
        ${row("Previous employer 1", employerPrev1)}
        ${row("Previous employer 2", employerPrev2)}
        ${row("Previous employer 3", employerPrev3)}
        ${row("Reference", referenceInfo)}
        ${row("Additional information", additionalInfo)}
        ${row("English / bilingual acknowledgment", "Yes")}
        ${row("Legal right to work / I-9 acknowledgment", "Yes")}
        ${row("Drug testing acknowledgment", "Yes")}
        ${row("Background check acknowledgment", "Yes")}
        ${row("Application terms agreement", "Yes")}
        ${row("Printed name", printedName)}
        ${row("Resume attached", attachments.some((a) => !a.filename.startsWith("signature-")) ? "Yes" : "No (optional)")}
      </table>
      <p style="margin-top:18px;color:#666;font-size:12px;">Signature image is attached. Applicant IP is not included in this email.</p>
    </div>
  `;

  const text = [
    "FOUR ELEMENTS NON-DOT EMPLOYMENT APPLICATION",
    "",
    `Applicant: ${fullName}`,
    `Email: ${email}`,
    `Phone: ${phone}`,
    `Address: ${addressLine.replace(/\n/g, ", ")}`,
    `Position: ${position}`,
    `Referral: ${referral}`,
    `Desired pay: ${desiredPay} (${payType})`,
    `Start date: ${startDate}`,
    `Education: ${education}`,
    "",
    "Qualifications:",
    qualifications,
    "",
    "Current employer:",
    employerCurrent,
    "",
    "Previous employer 1:",
    employerPrev1 || "—",
    "",
    "Previous employer 2:",
    employerPrev2 || "—",
    "",
    "Previous employer 3:",
    employerPrev3 || "—",
    "",
    "Reference:",
    referenceInfo,
    "",
    "Additional:",
    additionalInfo || "—",
    "",
    "Acknowledgments: English=Yes; Work auth/I-9=Yes; Drug test=Yes; Background=Yes; Terms=Yes",
    `Printed name: ${printedName}`,
  ].join("\n");

  const toEmail = clean(process.env.APPLICATION_TO_EMAIL, 200) || DEFAULT_TO;
  const fromEmail =
    clean(process.env.APPLICATION_FROM_EMAIL, 200) || "Four Elements Careers <onboarding@resend.dev>";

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
    // Do not leak provider details to the browser.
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
      "Your Non-DOT application was submitted successfully. Thank you for applying to Four Elements Oilfield Services.",
  });
}
