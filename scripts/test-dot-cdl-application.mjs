/**
 * Local API tests for /api/dot-cdl-application (mocked Resend).
 * Does not deploy, commit, or call the real Resend API.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "..");
const apiPath = join(root, "api", "dot-cdl-application.js");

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

function sampleLicense() {
  return {
    state: "NM",
    number: "D1234567",
    class_type: "Class A CDL",
    endorsements: "N",
    expiration: "2028-06-01",
  };
}

function sampleEmployer(overrides = {}) {
  return {
    name: "Sample Trucking LLC",
    phone: "575-555-0111",
    address: "100 Main St, Carlsbad, NM 88220",
    position: "CDL Driver",
    from: "01/2022",
    to: "Present",
    reason: "Seeking new opportunity",
    operated_cmv: "Yes",
    subject_fmcsr: "Yes",
    safety_sensitive: "Yes",
    ...overrides,
  };
}

function baseFields(overrides = {}) {
  const fields = {
    form_started_at: String(Date.now() - 5000),
    company_website: "",
    first_name: "Test",
    middle_name: "A",
    last_name: "Driver",
    suffix: "",
    email: "test.driver@example.com",
    phone: "575-555-0100",
    date_of_birth: "1990-05-15",
    ssn: "123-45-6789",
    street: "1400 W Derrick Rd",
    street2: "",
    city: "Carlsbad",
    state: "NM",
    postal: "88220",
    country: "United States",
    previous_addresses: "1400 W Derrick Rd, Carlsbad, NM 88220 — 01/2023–Present",
    application_type: "Driver",
    position: "Belly Dump Driver",
    start_date: "2026-04-01",
    referral: "Company website",
    exp_straight_truck: "2 years",
    exp_tractor_semi: "5 years / 250000 miles",
    exp_tanker: "",
    exp_other_trailer: "Belly dump 3 years",
    exp_other_equipment: "",
    exp_summary: "Class A CDL experience hauling aggregate with belly dump equipment.",
    accidents_none: "yes",
    violations_none: "yes",
    licenses_json: JSON.stringify([sampleLicense()]),
    accidents_json: "[]",
    violations_json: "[]",
    employment_history_json: JSON.stringify([
      sampleEmployer(),
      sampleEmployer({
        name: "Prior Carrier Inc",
        from: "01/2018",
        to: "12/2021",
        reason: "Laid off",
      }),
    ]),
    employment_gaps: "None",
    license_denied: "no",
    license_denied_details: "",
    license_suspended: "no",
    license_suspended_details: "",
    additional_info: "",
    printed_name: "Test A Driver",
    signature_date: "2026-12-14",
    signature_data: SIGNATURE,
    ack_english: "yes",
    ack_work_auth: "yes",
    ack_drug_test: "yes",
    ack_safety_history: "yes",
    ack_certify: "yes",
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
    response = await handler(new Request("http://localhost/api/dot-cdl-application", init));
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
  const frontendJs = readFileSync(join(root, "js", "dot-cdl-application.js"), "utf8");
  const frontendHtml = readFileSync(join(root, "dot-cdl-application.html"), "utf8");
  const apiSource = readFileSync(apiPath, "utf8");

  assert(
    "No Draft/Test/Review banners on production page",
    !/DRAFT|FOR REVIEW|Coming Soon|Mockup|Sample Application/i.test(frontendHtml) &&
      /DOT\/CDL Driver/.test(frontendHtml)
  );
  assert(
    "RESEND_API_KEY not in frontend JS/HTML",
    !/RESEND_API_KEY|re_[A-Za-z0-9]{10,}/.test(frontendJs + frontendHtml)
  );
  assert(
    "Frontend posts FormData to API (no applicant data in URL)",
    /fetch\(\s*["']\/api\/dot-cdl-application["']/.test(frontendJs) &&
      /method:\s*["']POST["']/.test(frontendJs) &&
      /body:\s*data/.test(frontendJs)
  );
  assert(
    "No license/SSN/medical image upload fields",
    !/ssn_card|cdl_front|medical_card|Documents\[/i.test(frontendHtml) &&
      /Do not upload Social Security card/i.test(frontendHtml)
  );
  assert(
    "Trucking CDL CTAs route to on-site DOT/CDL application",
    /href="\/dot-cdl-application"/.test(
      readFileSync(join(root, "divisions", "trucking.html"), "utf8")
    ) &&
      !/dotshield\.software/.test(
        readFileSync(join(root, "divisions", "trucking.html"), "utf8")
      )
  );
  assert(
    "Non-DOT application files untouched in this build contract",
    /non-dot-application-form/.test(
      readFileSync(join(root, "non-dot-application.html"), "utf8")
    )
  );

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
    {
      const res = await callHandler(handler, { method: "GET" });
      assert("GET returns 405", res.status === 405 && res.body.ok === false);
    }

    // Valid application
    {
      captured.length = 0;
      const pdf = new File([Buffer.from("%PDF-1.4 test resume")], "test-resume.pdf", {
        type: "application/pdf",
      });
      const res = await callHandler(handler, {
        formData: buildFormData(baseFields(), { resume: pdf }),
      });
      assert(
        "Valid application succeeds",
        res.status === 200 && res.body.ok === true,
        JSON.stringify(res.body)
      );
      const send = captured[0];
      assert("Calls Resend API", !!send && send.url.includes("api.resend.com/emails"));
      assert(
        "Recipient is LeeAnn",
        send &&
          Array.isArray(send.payload.to) &&
          send.payload.to[0] === "leeann.terrazas@4elementsoilfield.com"
      );
      assert(
        "From uses APPLICATION_FROM_EMAIL",
        send && send.payload.from === "applications@4elementsoilfieldservices.com"
      );
      assert(
        "Reply-To is applicant email",
        send && send.payload.reply_to === "test.driver@example.com"
      );
      assert(
        "Subject format",
        send &&
          send.payload.subject ===
            "New DOT/CDL Application — Test A Driver — Belly Dump Driver"
      );
      assert(
        "Email includes SSN and employment history",
        send &&
          /123-45-6789/.test(send.payload.text || "") &&
          /Sample Trucking LLC/.test(send.payload.text || "") &&
          /Prior Carrier Inc/.test(send.payload.text || "")
      );
      const atts = send?.payload?.attachments || [];
      const names = atts.map((a) => a.filename);
      const appPdf = atts.find((a) =>
        /^Four-Elements-DOT-CDL-Application-/i.test(a.filename || "")
      );
      assert(
        "Application PDF + resume attachments present",
        !!appPdf && names.some((n) => /resume/i.test(n) || n.endsWith(".pdf")),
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
          /NEW DOT\/CDL DRIVER APPLICATION/i.test(send?.payload?.html || "") &&
          /EMPLOYMENT HISTORY/i.test(send?.payload?.html || "") &&
          /ACCIDENT HISTORY/i.test(send?.payload?.html || "")
      );
      assert(
        "Auth header server-side only",
        !!send?.init?.headers?.Authorization?.startsWith("Bearer ") &&
          !JSON.stringify(res.body).includes("re_test")
      );
    }

    // Required fields
    {
      const res = await callHandler(handler, {
        formData: buildFormData(baseFields({ first_name: "", date_of_birth: "" })),
      });
      assert(
        "Required fields missing → 400",
        res.status === 400 && /First name|Date of birth/i.test(res.body.error || "")
      );
    }

    // Invalid email
    {
      const res = await callHandler(handler, {
        formData: buildFormData(baseFields({ email: "bad-email" })),
      });
      assert(
        "Invalid email → 400",
        res.status === 400 && /email/i.test(res.body.error || "")
      );
    }

    // Employment history additions (multiple employers already in base; require CMV flag)
    {
      const res = await callHandler(handler, {
        formData: buildFormData(
          baseFields({
            employment_history_json: JSON.stringify([
              sampleEmployer({ operated_cmv: "" }),
            ]),
          })
        ),
      });
      assert(
        "Incomplete employer entry → 400",
        res.status === 400 && /employer/i.test(res.body.error || "")
      );
    }

    // Accidents NONE behavior
    {
      captured.length = 0;
      const res = await callHandler(handler, {
        formData: buildFormData(
          baseFields({
            accidents_none: "yes",
            accidents_json: "[]",
          })
        ),
      });
      assert("Accidents NONE accepted", res.status === 200 && res.body.ok === true);
      assert(
        "Accidents email shows NONE",
        captured[0] &&
          /ACCIDENT HISTORY/i.test(captured[0].payload.text || "") &&
          /NONE/i.test(captured[0].payload.text || "")
      );
    }

    // Accidents required when not NONE
    {
      const res = await callHandler(handler, {
        formData: buildFormData(
          baseFields({
            accidents_none: "",
            accidents_json: "[]",
          })
        ),
      });
      assert(
        "Missing accidents without NONE → 400",
        res.status === 400 && /Accident/i.test(res.body.error || "")
      );
    }

    // Valid accident entry
    {
      captured.length = 0;
      const res = await callHandler(handler, {
        formData: buildFormData(
          baseFields({
            accidents_none: "",
            accidents_json: JSON.stringify([
              {
                date: "2024-01-10",
                nature: "Rear-end",
                fatalities: "None",
                injuries: "None",
                hazmat: "No",
              },
            ]),
          })
        ),
      });
      assert("Accident entry accepted", res.status === 200 && res.body.ok === true);
      assert(
        "Accident appears in email",
        captured[0] && /Rear-end/.test(captured[0].payload.text || "")
      );
    }

    // Violations NONE
    {
      const res = await callHandler(handler, {
        formData: buildFormData(
          baseFields({
            violations_none: "yes",
            violations_json: "[]",
          })
        ),
      });
      assert("Violations NONE accepted", res.status === 200 && res.body.ok === true);
    }

    // Violations required when not NONE
    {
      const res = await callHandler(handler, {
        formData: buildFormData(
          baseFields({
            violations_none: "",
            violations_json: "[]",
          })
        ),
      });
      assert(
        "Missing violations without NONE → 400",
        res.status === 400 && /violation/i.test(res.body.error || "")
      );
    }

    // License history yes requires explanation
    {
      const res = await callHandler(handler, {
        formData: buildFormData(
          baseFields({
            license_denied: "yes",
            license_denied_details: "",
          })
        ),
      });
      assert(
        "License denial Yes without details → 400",
        res.status === 400 && /denial/i.test(res.body.error || "")
      );
    }

    {
      captured.length = 0;
      const res = await callHandler(handler, {
        formData: buildFormData(
          baseFields({
            license_suspended: "yes",
            license_suspended_details: "Suspended 2019 for unpaid tickets; reinstated 2020.",
          })
        ),
      });
      assert(
        "License suspension with details accepted",
        res.status === 200 && res.body.ok === true
      );
      assert(
        "Suspension details in email",
        captured[0] && /unpaid tickets/.test(captured[0].payload.text || "")
      );
    }

    // Missing acknowledgments
    {
      const fields = baseFields();
      delete fields.ack_certify;
      const res = await callHandler(handler, { formData: buildFormData(fields) });
      assert(
        "Missing certification acknowledgment → 400",
        res.status === 400 && /Certification/i.test(res.body.error || "")
      );
    }

    // Missing signature
    {
      const res = await callHandler(handler, {
        formData: buildFormData(baseFields({ signature_data: "" })),
      });
      assert(
        "Missing signature → 400",
        res.status === 400 && /Signature/i.test(res.body.error || "")
      );
    }

    // Optional resume omitted
    {
      captured.length = 0;
      const res = await callHandler(handler, {
        formData: buildFormData(baseFields()),
      });
      assert("Optional resume omitted OK", res.status === 200 && res.body.ok === true);
      const names = (captured[0]?.payload?.attachments || []).map((a) => a.filename);
      assert(
        "Only application PDF attached when no resume",
        names.length === 1 && /^Four-Elements-DOT-CDL-Application-/i.test(names[0])
      );
    }

    // Invalid upload type
    {
      const bad = new File([Buffer.from("not a resume")], "photo.exe", {
        type: "application/octet-stream",
      });
      const res = await callHandler(handler, {
        formData: buildFormData(baseFields(), { resume: bad }),
      });
      assert(
        "Invalid resume type → 400",
        res.status === 400 && /PDF or Word/i.test(res.body.error || "")
      );
    }

    // Oversized upload
    {
      const big = new File([Buffer.alloc(3 * 1024 * 1024 + 10, 1)], "big.pdf", {
        type: "application/pdf",
      });
      const res = await callHandler(handler, {
        formData: buildFormData(baseFields(), { resume: big }),
      });
      assert(
        "Oversized resume → 400",
        res.status === 400 && /3 MB/i.test(res.body.error || "")
      );
    }

    // Honeypot
    {
      captured.length = 0;
      const res = await callHandler(handler, {
        formData: buildFormData(baseFields({ company_website: "http://spam.example" })),
      });
      assert(
        "Honeypot fake success / no Resend",
        res.status === 200 && res.body.ok === true && captured.length === 0
      );
    }

    // Too fast
    {
      const res = await callHandler(handler, {
        formData: buildFormData(baseFields({ form_started_at: String(Date.now()) })),
      });
      assert(
        "Too-fast submission → 400",
        res.status === 400 && /moment|complete/i.test(res.body.error || "")
      );
    }

    // Missing env
    {
      const res = await callHandler(handler, {
        formData: buildFormData(baseFields()),
        env: { RESEND_API_KEY: null },
      });
      assert(
        "Missing RESEND_API_KEY → 503",
        res.status === 503 && res.body.code === "EMAIL_NOT_CONFIGURED"
      );
    }

    // API error
    {
      globalThis.__RESEND_FAIL__ = true;
      const res = await callHandler(handler, {
        formData: buildFormData(baseFields()),
      });
      globalThis.__RESEND_FAIL__ = false;
      assert(
        "Resend failure → 502 without leaking details",
        res.status === 502 &&
          res.body.code === "EMAIL_DELIVERY_FAILED" &&
          !/forced failure|resend/i.test(JSON.stringify(res.body))
      );
    }

    assert(
      "Env contract present in API",
      /process\.env\.RESEND_API_KEY/.test(apiSource) &&
        /process\.env\.APPLICATION_FROM_EMAIL/.test(apiSource) &&
        /process\.env\.APPLICATION_TO_EMAIL/.test(apiSource)
    );

    assert(
      "Uses §391.21 certification text in HTML",
      /This certifies that this application was completed by me/i.test(frontendHtml)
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
