/**
 * Email-safe HTML builders for employment application notices.
 * Inline styles only — no JS, external CSS, or complex frameworks.
 */

export function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function displayValue(value) {
  const text = String(value ?? "").trim();
  return text ? escapeHtml(text) : "—";
}

function fieldRow(label, value) {
  return `
    <tr>
      <td style="padding:8px 10px;border-bottom:1px solid #e5e8ee;vertical-align:top;width:34%;font-family:Arial,Helvetica,sans-serif;font-size:13px;font-weight:700;color:#0A2540;">
        ${escapeHtml(label)}
      </td>
      <td style="padding:8px 10px;border-bottom:1px solid #e5e8ee;vertical-align:top;font-family:Arial,Helvetica,sans-serif;font-size:13px;color:#12233a;line-height:1.45;white-space:pre-wrap;word-break:break-word;">
        ${displayValue(value)}
      </td>
    </tr>`;
}

function sectionBlock(title, rows) {
  const body = (rows || [])
    .map((r) => fieldRow(r.label, r.value))
    .join("");
  return `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;margin:0 0 18px;background:#ffffff;">
      <tr>
        <td style="padding:10px 12px;background:#0A2540;font-family:Arial,Helvetica,sans-serif;font-size:13px;font-weight:700;letter-spacing:0.04em;color:#ffffff;">
          ${escapeHtml(title)}
        </td>
      </tr>
      <tr>
        <td style="padding:0;border:1px solid #d7dce5;border-top:0;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">
            ${body}
          </table>
        </td>
      </tr>
    </table>`;
}

/**
 * @param {object} opts
 * @param {'non-dot'|'dot-cdl'} opts.kind
 * @param {object} opts.summary - applicant, position, phone, email, date
 * @param {Array<{title:string, rows:Array<{label:string,value:string}>}>} opts.sections
 * @param {string} [opts.note]
 * @param {string} [opts.footer]
 */
export function buildApplicationEmailHtml(opts) {
  const kind = opts.kind;
  const headline =
    kind === "dot-cdl"
      ? "NEW DOT/CDL DRIVER APPLICATION"
      : "NEW NON-DOT EMPLOYMENT APPLICATION";
  const accent = kind === "dot-cdl" ? "#0A2540" : "#E36A2C";
  const s = opts.summary || {};

  const sectionsHtml = (opts.sections || [])
    .map((sec) => sectionBlock(sec.title, sec.rows))
    .join("");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(headline)}</title>
</head>
<body style="margin:0;padding:0;background:#f2f4f7;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;background:#f2f4f7;">
    <tr>
      <td align="center" style="padding:16px 10px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;max-width:640px;width:100%;">
          <tr>
            <td style="padding:18px 16px;background:#0A2540;text-align:center;">
              <div style="font-family:Arial,Helvetica,sans-serif;font-size:18px;font-weight:700;letter-spacing:0.06em;color:#ffffff;">
                FOUR ELEMENTS OILFIELD SERVICES
              </div>
              <div style="margin-top:8px;font-family:Arial,Helvetica,sans-serif;font-size:15px;font-weight:700;color:#ffffff;">
                ${escapeHtml(headline)}
              </div>
            </td>
          </tr>
          <tr>
            <td style="padding:14px 16px;background:#ffffff;border-left:4px solid ${accent};">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">
                ${fieldRow("Applicant", s.applicant)}
                ${fieldRow("Position", s.position)}
                ${fieldRow("Phone", s.phone)}
                ${fieldRow("Email", s.email)}
                ${fieldRow("Application Date", s.date)}
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:16px 10px 8px;background:#f2f4f7;">
              ${
                opts.note
                  ? `<div style="margin:0 0 14px;padding:10px 12px;background:#fff8f0;border:1px solid #f0d7bf;font-family:Arial,Helvetica,sans-serif;font-size:12px;color:#5a3b1a;line-height:1.4;">${escapeHtml(opts.note)}</div>`
                  : ""
              }
              ${sectionsHtml}
              <p style="margin:8px 4px 0;font-family:Arial,Helvetica,sans-serif;font-size:12px;color:#667084;line-height:1.4;">
                ${escapeHtml(
                  opts.footer ||
                    "A completed application PDF is attached. Applicant résumé is attached when provided. Applicant IP is not included."
                )}
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:14px 16px;background:#0A2540;text-align:center;font-family:Arial,Helvetica,sans-serif;font-size:11px;color:#d7deea;line-height:1.4;">
              4 Elements Oilfield Services LLC · 1400 W. Derrick Rd., Carlsbad, NM 88220 · (575) 941-3311
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function buildApplicationEmailText(opts) {
  const kind = opts.kind;
  const headline =
    kind === "dot-cdl"
      ? "NEW DOT/CDL DRIVER APPLICATION"
      : "NEW NON-DOT EMPLOYMENT APPLICATION";
  const s = opts.summary || {};
  const lines = [
    "FOUR ELEMENTS OILFIELD SERVICES",
    headline,
    "",
    `Applicant: ${s.applicant || "—"}`,
    `Position: ${s.position || "—"}`,
    `Phone: ${s.phone || "—"}`,
    `Email: ${s.email || "—"}`,
    `Application Date: ${s.date || "—"}`,
    "",
  ];
  if (opts.note) {
    lines.push(opts.note, "");
  }
  for (const sec of opts.sections || []) {
    lines.push(sec.title);
    lines.push("-".repeat(Math.min(sec.title.length, 40)));
    for (const row of sec.rows || []) {
      const val = String(row.value ?? "").trim() || "—";
      lines.push(`${row.label}: ${val}`);
    }
    lines.push("");
  }
  lines.push(
    opts.footer ||
      "A completed application PDF is attached. Applicant résumé is attached when provided."
  );
  return lines.join("\n");
}

export function safeFilenamePart(name) {
  return String(name || "Applicant")
    .replace(/[^\w.\- ()]+/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 80)
    .replace(/^-|-$/g, "") || "Applicant";
}
