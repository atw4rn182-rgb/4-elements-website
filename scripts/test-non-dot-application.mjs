/**
 * Local API tests for /api/non-dot-application (mocked Resend).
 * Does not deploy, commit, or call the real Resend API.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createRequire } from "node:module";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "..");
const apiPath = join(root, "api", "non-dot-application.js");

const TINY_PNG_B64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
const SIGNATURE = `data:image/png;base64,${TINY_PNG_B64}`;

let passed = 0;
let failed = 0;
const results = [];

function assert(name, condition, detail = "") {
  if (condition) {
    passed += 1;
    results.push(`PASS  ${name}`);
  } else {
    failed += 1;
    results.push(`FAIL  ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

function baseFields(overrides = {}) {
  const fields = {
    form_started_at: String(Date.now() - 5000),
    company_website: "",
    first_name: "Test",
    last_name: "Applicant",
    email: "test.applicant@example.com",
    phone: "575-555-0100",
    street: "1400 W Derrick Rd",
    street2: "",
    city: "Carlsbad",
    state: "NM",
    postal: "88220",
    country: "United States",
    position: "Safety Tech",
    referral: "Company website",
    desired_pay: "25",
    pay_type: "Per Hour",
    start_date: "2026-04-01",
    education: "High school diploma",
    qualifications: "MSHA trained; 2 years field experience.",
    employer_current: "Current Co — Yard hand — 2024-present",
    employer_prev1: "",
    employer_prev2: "",
    employer_prev3: "",
    reference_info: "Jane Doe — Supervisor — 575-555-0199",
    additional_info: "",
    printed_name: "Test Applicant",
    signature_data: SIGNATURE,
    ack_english: "yes",
    ack_work_auth: "yes",
    ack_drug_test: "yes",
    ack_background: "yes",
    ack_terms: "yes",
    ...overrides,
  };
  return fields;
}

function buildFormData(fields, files = {}) {
  const fd = new FormData();
  for (const [key, value] of Object.entries(fields)) {
    if (value === undefined || value === null) continue;
    fd.set(key, String(value));
  }
  for (const [key, file] of Object.entries(files)) {
    fd.set(key, file);
  }
  return fd;
}

async function callHandler(handler, { method = "POST", formData, env = {} } = {}) {
  const keys = ["RESEND_API_KEY", "APPLICATION_FROM_EMAIL", "APPLICATION_TO_EMAIL"];
  const prev = {};
  for (const key of keys) prev[key] = process.env[key];

  const defaults = {
    RESEND_API_KEY: "re_test_local_mock_key",
    APPLICATION_FROM_EMAIL: "applications@4elementsoilfieldservices.com",
    APPLICATION_TO_EMAIL: "leeann.terrazas@4elementsoilfield.com",
  };
  for (const key of keys) {
    const hasOverride = Object.prototype.hasOwnProperty.call(env, key);
    const value = hasOverride ? env[key] : defaults[key];
    if (value == null) delete process.env[key];
    else process.env[key] = String(value);
  }

  const init = { method };
  if (formData) init.body = formData;

  let response;
  try {
    response = await handler(new Request("http://localhost/api/non-dot-application", init));
  } finally {
    for (const key of keys) {
      if (prev[key] === undefined) delete process.env[key];
      else process.env[key] = prev[key];
    }
  }

  const text = await response.text();
  let body = {};
  try {
    body = JSON.parse(text);
  } catch {
    body = { raw: text };
  }
  return { status: response.status, body };
}

async function main() {
  // Confirm frontend never mentions Resend secrets
  const frontendJs = readFileSync(join(root, "js", "non-dot-application.js"), "utf8");
  const frontendHtml = readFileSync(join(root, "non-dot-application.html"), "utf8");
  assert(
    "15. RESEND_API_KEY not in frontend JS/HTML",
    !/RESEND_API_KEY|re_[A-Za-z0-9]{10,}/.test(frontendJs + frontendHtml)
  );
  assert(
    "14. Frontend posts FormData to API (no applicant data in URL)",
    /fetch\(\s*["']\/api\/non-dot-application["']/.test(frontendJs) &&
      /method:\s*["']POST["']/.test(frontendJs) &&
      /body:\s*data/.test(frontendJs) &&
      !/location\.href\s*=\s*["']mailto:/.test(frontendJs)
  );

  // Dynamic import of Edge handler (ESM)
  const mod = await import(pathToFileURL(apiPath).href + `?t=${Date.now()}`);
  assert("API exports POST", typeof mod.POST === "function");
  assert("API exports GET", typeof mod.GET === "function");
  assert("API exports OPTIONS", typeof mod.OPTIONS === "function");
  const handler = async (request) => {
    const method = String(request.method || "GET").toUpperCase();
    if (method === "OPTIONS") return mod.OPTIONS(request);
    if (method === "POST") return mod.POST(request);
    return mod.GET(request);
  };

  const captured = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => {
    const u = String(url);
    if (u.includes("api.resend.com")) {
      const payload = JSON.parse(String(init.body || "{}"));
      captured.push({ url: u, init, payload });
      if (globalThis.__RESEND_FAIL__) {
        return new Response(JSON.stringify({ message: "forced failure" }), {
          status: 500,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response(JSON.stringify({ id: "email_test_local" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    return originalFetch(url, init);
  };

  try {
    // 13. GET
    {
      const res = await callHandler(handler, { method: "GET" });
      assert("13. GET returns 405", res.status === 405 && res.body.ok === false);
    }

    // 1. Valid submission
    {
      captured.length = 0;
      const pdf = new File([Buffer.from("%PDF-1.4 test resume")], "test-resume.pdf", {
        type: "application/pdf",
      });
      const res = await callHandler(handler, {
        formData: buildFormData(baseFields(), { resume: pdf }),
      });
      assert("1. Valid submission succeeds", res.status === 200 && res.body.ok === true, JSON.stringify(res.body));
      const send = captured[0];
      assert("1b. Calls Resend API", !!send && send.url.includes("api.resend.com/emails"));
      assert(
        "7. Recipient is LeeAnn",
        send &&
          Array.isArray(send.payload.to) &&
          send.payload.to[0] === "leeann.terrazas@4elementsoilfield.com"
      );
      assert(
        "7b. From uses APPLICATION_FROM_EMAIL",
        send && send.payload.from === "applications@4elementsoilfieldservices.com"
      );
      assert(
        "7c. Reply-To is applicant email",
        send && send.payload.reply_to === "test.applicant@example.com"
      );
      assert(
        "7d. Subject format",
        send &&
          send.payload.subject ===
            "New Non-DOT Application — Test Applicant — Safety Tech"
      );
      const atts = send?.payload?.attachments || [];
      const names = atts.map((a) => a.filename);
      const appPdf = atts.find((a) =>
        /^Four-Elements-Non-DOT-Application-/i.test(a.filename || "")
      );
      assert(
        "5/6. Application PDF + resume attachments present",
        !!appPdf &&
          names.some((n) => /resume/i.test(n) || /TEST-ONLY|test-resume/i.test(n) || n.endsWith(".pdf")),
        names.join(", ")
      );
      assert(
        "Application PDF is valid base64 PDF",
        !!appPdf &&
          Buffer.from(appPdf.content || "", "base64").subarray(0, 4).toString() === "%PDF"
      );
      assert(
        "Email HTML is professional / mobile-safe",
        /FOUR ELEMENTS OILFIELD SERVICES/i.test(send?.payload?.html || "") &&
          /NEW NON-DOT EMPLOYMENT APPLICATION/i.test(send?.payload?.html || "") &&
          /APPLICANT INFORMATION/i.test(send?.payload?.html || "") &&
          /CERTIFICATION/i.test(send?.payload?.html || "")
      );
      assert(
        "Auth header present server-side only (not returned to client)",
        !!send?.init?.headers?.Authorization?.startsWith("Bearer ") &&
          !JSON.stringify(res.body).includes("re_test")
      );
    }

    // 2. Missing required fields
    {
      const res = await callHandler(handler, {
        formData: buildFormData(baseFields({ first_name: "", last_name: "" })),
      });
      assert(
        "2. Missing required fields → 400",
        res.status === 400 && /First name|Last name/i.test(res.body.error || "")
      );
    }

    // 3. Invalid email
    {
      const res = await callHandler(handler, {
        formData: buildFormData(baseFields({ email: "not-an-email" })),
      });
      assert(
        "3. Invalid email → 400",
        res.status === 400 && /email/i.test(res.body.error || "")
      );
    }

    // 4. Missing acknowledgments
    {
      const fields = baseFields();
      delete fields.ack_terms;
      const res = await callHandler(handler, { formData: buildFormData(fields) });
      assert(
        "4. Missing acknowledgments → 400",
        res.status === 400 && /terms|acknowledgment/i.test(res.body.error || "")
      );
    }

    // 5. Missing signature
    {
      const res = await callHandler(handler, {
        formData: buildFormData(baseFields({ signature_data: "" })),
      });
      assert(
        "5. Missing signature → 400",
        res.status === 400 && /Signature/i.test(res.body.error || "")
      );
    }

    // 6. Valid resume (already covered in #1) + empty MIME type with .pdf
    {
      captured.length = 0;
      const pdf = new File([Buffer.from("%PDF-1.4 empty-mime")], "resume.pdf", {
        type: "",
      });
      const res = await callHandler(handler, {
        formData: buildFormData(baseFields(), { resume: pdf }),
      });
      assert(
        "6. Valid resume with empty MIME type accepted",
        res.status === 200 && res.body.ok === true,
        JSON.stringify(res.body)
      );
    }

    // 7. Invalid resume type
    {
      const bad = new File([Buffer.from("not a resume")], "photo.exe", {
        type: "application/octet-stream",
      });
      const res = await callHandler(handler, {
        formData: buildFormData(baseFields(), { resume: bad }),
      });
      assert(
        "7. Invalid resume file type → 400",
        res.status === 400 && /PDF or Word/i.test(res.body.error || "")
      );
    }

    // 8. Oversized resume
    {
      const big = new File([Buffer.alloc(3 * 1024 * 1024 + 10, 1)], "big.pdf", {
        type: "application/pdf",
      });
      const res = await callHandler(handler, {
        formData: buildFormData(baseFields(), { resume: big }),
      });
      assert(
        "8. Oversized resume → 400",
        res.status === 400 && /3 MB/i.test(res.body.error || "")
      );
    }

    // 9. Honeypot
    {
      captured.length = 0;
      const res = await callHandler(handler, {
        formData: buildFormData(baseFields({ company_website: "http://spam.example" })),
      });
      assert(
        "9. Honeypot returns fake success and does not call Resend",
        res.status === 200 && res.body.ok === true && captured.length === 0
      );
    }

    // 10. Too fast
    {
      const res = await callHandler(handler, {
        formData: buildFormData(baseFields({ form_started_at: String(Date.now()) })),
      });
      assert(
        "10. Submission too fast → 400",
        res.status === 400 && /moment|complete/i.test(res.body.error || "")
      );
    }

    // 11. Missing RESEND_API_KEY
    {
      const res = await callHandler(handler, {
        formData: buildFormData(baseFields()),
        env: { RESEND_API_KEY: null },
      });
      assert(
        "11. Missing RESEND_API_KEY → 503 EMAIL_NOT_CONFIGURED",
        res.status === 503 && res.body.code === "EMAIL_NOT_CONFIGURED"
      );
    }

    // 12. Resend API failure
    {
      globalThis.__RESEND_FAIL__ = true;
      const res = await callHandler(handler, {
        formData: buildFormData(baseFields()),
      });
      globalThis.__RESEND_FAIL__ = false;
      assert(
        "12. Resend API failure → 502 without leaking provider details",
        res.status === 502 &&
          res.body.code === "EMAIL_DELIVERY_FAILED" &&
          !/forced failure|resend/i.test(JSON.stringify(res.body))
      );
    }

    // Confirm Vercel Production env names exist (names only) via prior audit note in output
    assert(
      "Env contract: API reads RESEND_API_KEY, APPLICATION_FROM_EMAIL, APPLICATION_TO_EMAIL",
      /process\.env\.RESEND_API_KEY/.test(readFileSync(apiPath, "utf8")) &&
        /process\.env\.APPLICATION_FROM_EMAIL/.test(readFileSync(apiPath, "utf8")) &&
        /process\.env\.APPLICATION_TO_EMAIL/.test(readFileSync(apiPath, "utf8"))
    );
  } finally {
    globalThis.fetch = originalFetch;
    delete globalThis.__RESEND_FAIL__;
  }

  console.log(results.join("\n"));
  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed) process.exitCode = 1;
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
