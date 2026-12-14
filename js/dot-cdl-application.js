(function () {
  "use strict";

  var form = document.getElementById("dot-cdl-application-form");
  if (!form) return;

  var statusEl = document.getElementById("application-status");
  var submitBtn = document.getElementById("application-submit");
  var startedInput = form.querySelector('input[name="form_started_at"]');
  var signatureInput = form.querySelector('input[name="signature_data"]');
  var canvas = document.getElementById("signature-pad");
  var clearBtn = document.getElementById("signature-clear");
  var resumeInput = document.getElementById("resume");
  var MAX_RESUME_BYTES = 3 * 1024 * 1024;
  var ALLOWED_EXT = /\.(pdf|doc|docx)$/i;
  var MAX_EMPLOYERS = 20;
  var MAX_LICENSES = 6;
  var MAX_ACCIDENTS = 12;
  var MAX_VIOLATIONS = 12;

  if (startedInput) {
    startedInput.value = String(Date.now());
  }

  var signatureDate = document.getElementById("signature_date");
  if (signatureDate && !signatureDate.value) {
    var today = new Date();
    var yyyy = today.getFullYear();
    var mm = String(today.getMonth() + 1).padStart(2, "0");
    var dd = String(today.getDate()).padStart(2, "0");
    signatureDate.value = yyyy + "-" + mm + "-" + dd;
  }

  function showStatus(message, isError) {
    if (!statusEl) return;
    statusEl.hidden = false;
    statusEl.textContent = message;
    statusEl.classList.toggle("is-error", !!isError);
  }

  function setSubmitting(busy) {
    if (!submitBtn) return;
    submitBtn.disabled = busy;
    submitBtn.textContent = busy ? "Submitting…" : "Submit Application";
  }

  /* Signature pad ---------------------------------------------------------- */
  var drawing = false;
  var hasStroke = false;
  var ctx = null;

  function sizeCanvas() {
    if (!canvas) return;
    var ratio = Math.max(window.devicePixelRatio || 1, 1);
    var rect = canvas.getBoundingClientRect();
    var width = Math.max(Math.floor(rect.width), 280);
    var height = Math.max(Math.floor(rect.height), 140);
    canvas.width = Math.floor(width * ratio);
    canvas.height = Math.floor(height * ratio);
    ctx = canvas.getContext("2d");
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.lineWidth = 2.2;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#0A2540";
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
    hasStroke = false;
    if (signatureInput) signatureInput.value = "";
  }

  function pointFromEvent(event) {
    var rect = canvas.getBoundingClientRect();
    var src = event.touches && event.touches[0] ? event.touches[0] : event;
    return { x: src.clientX - rect.left, y: src.clientY - rect.top };
  }

  function startDraw(event) {
    if (!ctx) return;
    event.preventDefault();
    drawing = true;
    var p = pointFromEvent(event);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
  }

  function moveDraw(event) {
    if (!drawing || !ctx) return;
    event.preventDefault();
    var p = pointFromEvent(event);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    hasStroke = true;
  }

  function endDraw(event) {
    if (!drawing) return;
    if (event) event.preventDefault();
    drawing = false;
    if (hasStroke && signatureInput && canvas) {
      signatureInput.value = canvas.toDataURL("image/png");
    }
  }

  if (canvas) {
    sizeCanvas();
    window.addEventListener("resize", function () {
      if (!hasStroke) sizeCanvas();
    });
    canvas.addEventListener("mousedown", startDraw);
    canvas.addEventListener("mousemove", moveDraw);
    window.addEventListener("mouseup", endDraw);
    canvas.addEventListener("touchstart", startDraw, { passive: false });
    canvas.addEventListener("touchmove", moveDraw, { passive: false });
    canvas.addEventListener("touchend", endDraw, { passive: false });
    canvas.addEventListener("touchcancel", endDraw, { passive: false });
  }

  if (clearBtn) {
    clearBtn.addEventListener("click", function () {
      sizeCanvas();
    });
  }

  /* Repeatable blocks ------------------------------------------------------ */
  function el(tag, className, html) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (html != null) node.innerHTML = html;
    return node;
  }

  function fieldGroup(labelText, inputHtml) {
    var group = el("div", "form__group");
    var label = el("label");
    label.innerHTML = labelText;
    group.appendChild(label);
    var wrap = el("div");
    wrap.innerHTML = inputHtml;
    while (wrap.firstChild) group.appendChild(wrap.firstChild);
    return group;
  }

  function makeCard(title, bodyNodes, onRemove) {
    var card = el("div", "repeat-card");
    var head = el("div", "repeat-card__head");
    head.appendChild(el("strong", null, title));
    var removeBtn = el("button", "btn btn--outline repeat-card__remove");
    removeBtn.type = "button";
    removeBtn.textContent = "Remove";
    removeBtn.addEventListener("click", onRemove);
    head.appendChild(removeBtn);
    card.appendChild(head);
    bodyNodes.forEach(function (n) {
      card.appendChild(n);
    });
    return card;
  }

  /* Licenses */
  var licensesList = document.getElementById("licenses-list");
  var licenses = [];

  function renderLicenses() {
    licensesList.innerHTML = "";
    licenses.forEach(function (item, index) {
      var rows = [
        fieldGroup(
          "Issuing State / Authority <span aria-hidden=\"true\">*</span>",
          '<input type="text" data-field="state" value="' +
            escapeAttr(item.state) +
            '" required>'
        ),
        fieldGroup(
          "License Number <span aria-hidden=\"true\">*</span>",
          '<input type="text" data-field="number" value="' +
            escapeAttr(item.number) +
            '" required>'
        ),
        fieldGroup(
          "License Class / Type",
          '<input type="text" data-field="class_type" value="' +
            escapeAttr(item.class_type) +
            '" placeholder="e.g. Class A CDL">'
        ),
        fieldGroup(
          "Endorsements",
          '<input type="text" data-field="endorsements" value="' +
            escapeAttr(item.endorsements) +
            '">'
        ),
        fieldGroup(
          "Expiration Date <span aria-hidden=\"true\">*</span>",
          '<input type="date" data-field="expiration" value="' +
            escapeAttr(item.expiration) +
            '" required>'
        ),
      ];
      var row1 = el("div", "form__row");
      row1.appendChild(rows[0]);
      row1.appendChild(rows[1]);
      var row2 = el("div", "form__row");
      row2.appendChild(rows[2]);
      row2.appendChild(rows[3]);
      var card = makeCard("License " + (index + 1), [row1, row2, rows[4]], function () {
        if (licenses.length <= 1) return;
        licenses.splice(index, 1);
        renderLicenses();
      });
      bindCardFields(card, item);
      licensesList.appendChild(card);
    });
  }

  function escapeAttr(value) {
    return String(value || "")
      .replace(/&/g, "&amp;")
      .replace(/"/g, "&quot;")
      .replace(/</g, "&lt;");
  }

  function bindCardFields(card, item) {
    card.querySelectorAll("[data-field]").forEach(function (input) {
      input.addEventListener("input", function () {
        item[input.getAttribute("data-field")] = input.value;
      });
      input.addEventListener("change", function () {
        item[input.getAttribute("data-field")] = input.value;
      });
    });
  }

  function addLicense(seed) {
    if (licenses.length >= MAX_LICENSES) return;
    licenses.push(
      Object.assign(
        { state: "", number: "", class_type: "", endorsements: "", expiration: "" },
        seed || {}
      )
    );
    renderLicenses();
  }

  document.getElementById("add-license").addEventListener("click", function () {
    addLicense();
  });
  addLicense();

  /* Accidents */
  var accidentsList = document.getElementById("accidents-list");
  var accidentsNone = document.getElementById("accidents_none");
  var accidents = [];

  function renderAccidents() {
    accidentsList.innerHTML = "";
    var disabled = accidentsNone && accidentsNone.checked;
    document.getElementById("add-accident").disabled = disabled;
    accidentsList.hidden = disabled;
    if (disabled) return;
    accidents.forEach(function (item, index) {
      var dateF = fieldGroup(
        "Date <span aria-hidden=\"true\">*</span>",
        '<input type="date" data-field="date" value="' + escapeAttr(item.date) + '">'
      );
      var natureF = fieldGroup(
        "Nature of accident <span aria-hidden=\"true\">*</span>",
        '<input type="text" data-field="nature" value="' + escapeAttr(item.nature) + '">'
      );
      var fatF = fieldGroup(
        "Fatalities <span aria-hidden=\"true\">*</span>",
        '<input type="text" data-field="fatalities" value="' +
          escapeAttr(item.fatalities) +
          '" placeholder="Number or None">'
      );
      var injF = fieldGroup(
        "Injuries <span aria-hidden=\"true\">*</span>",
        '<input type="text" data-field="injuries" value="' +
          escapeAttr(item.injuries) +
          '" placeholder="Number or None">'
      );
      var hazF = fieldGroup(
        "Hazardous materials / chemical spill",
        '<input type="text" data-field="hazmat" value="' +
          escapeAttr(item.hazmat) +
          '" placeholder="Yes/No and details if any">'
      );
      var row1 = el("div", "form__row");
      row1.appendChild(dateF);
      row1.appendChild(natureF);
      var row2 = el("div", "form__row");
      row2.appendChild(fatF);
      row2.appendChild(injF);
      var card = makeCard(
        "Accident " + (index + 1),
        [row1, row2, hazF],
        function () {
          accidents.splice(index, 1);
          renderAccidents();
        }
      );
      bindCardFields(card, item);
      accidentsList.appendChild(card);
    });
  }

  function addAccident() {
    if (accidents.length >= MAX_ACCIDENTS) return;
    accidents.push({
      date: "",
      nature: "",
      fatalities: "",
      injuries: "",
      hazmat: "",
    });
    renderAccidents();
  }

  document.getElementById("add-accident").addEventListener("click", addAccident);
  if (accidentsNone) {
    accidentsNone.addEventListener("change", function () {
      if (accidentsNone.checked) {
        accidents = [];
      } else if (!accidents.length) {
        addAccident();
      }
      renderAccidents();
    });
  }
  renderAccidents();

  /* Violations */
  var violationsList = document.getElementById("violations-list");
  var violationsNone = document.getElementById("violations_none");
  var violations = [];

  function renderViolations() {
    violationsList.innerHTML = "";
    var disabled = violationsNone && violationsNone.checked;
    document.getElementById("add-violation").disabled = disabled;
    violationsList.hidden = disabled;
    if (disabled) return;
    violations.forEach(function (item, index) {
      var dateF = fieldGroup(
        "Date <span aria-hidden=\"true\">*</span>",
        '<input type="date" data-field="date" value="' + escapeAttr(item.date) + '">'
      );
      var violF = fieldGroup(
        "Violation <span aria-hidden=\"true\">*</span>",
        '<input type="text" data-field="violation" value="' +
          escapeAttr(item.violation) +
          '">'
      );
      var stateF = fieldGroup(
        "State <span aria-hidden=\"true\">*</span>",
        '<input type="text" data-field="state" value="' + escapeAttr(item.state) + '">'
      );
      var penF = fieldGroup(
        "Penalty",
        '<input type="text" data-field="penalty" value="' + escapeAttr(item.penalty) + '">'
      );
      var row1 = el("div", "form__row");
      row1.appendChild(dateF);
      row1.appendChild(violF);
      var row2 = el("div", "form__row");
      row2.appendChild(stateF);
      row2.appendChild(penF);
      var card = makeCard("Violation " + (index + 1), [row1, row2], function () {
        violations.splice(index, 1);
        renderViolations();
      });
      bindCardFields(card, item);
      violationsList.appendChild(card);
    });
  }

  function addViolation() {
    if (violations.length >= MAX_VIOLATIONS) return;
    violations.push({ date: "", violation: "", state: "", penalty: "" });
    renderViolations();
  }

  document.getElementById("add-violation").addEventListener("click", addViolation);
  if (violationsNone) {
    violationsNone.addEventListener("change", function () {
      if (violationsNone.checked) {
        violations = [];
      } else if (!violations.length) {
        addViolation();
      }
      renderViolations();
    });
  }
  renderViolations();

  /* Employers */
  var employersList = document.getElementById("employers-list");
  var employers = [];

  function renderEmployers() {
    employersList.innerHTML = "";
    employers.forEach(function (item, index) {
      var nameF = fieldGroup(
        "Employer Name <span aria-hidden=\"true\">*</span>",
        '<input type="text" data-field="name" value="' + escapeAttr(item.name) + '">'
      );
      var phoneF = fieldGroup(
        "Phone",
        '<input type="tel" data-field="phone" value="' + escapeAttr(item.phone) + '">'
      );
      var addrF = fieldGroup(
        "Address <span aria-hidden=\"true\">*</span>",
        '<input type="text" data-field="address" value="' + escapeAttr(item.address) + '">'
      );
      var posF = fieldGroup(
        "Position Held <span aria-hidden=\"true\">*</span>",
        '<input type="text" data-field="position" value="' + escapeAttr(item.position) + '">'
      );
      var fromF = fieldGroup(
        "From (Month/Year) <span aria-hidden=\"true\">*</span>",
        '<input type="text" data-field="from" value="' +
          escapeAttr(item.from) +
          '" placeholder="MM/YYYY">'
      );
      var toF = fieldGroup(
        "To (Month/Year) <span aria-hidden=\"true\">*</span>",
        '<input type="text" data-field="to" value="' +
          escapeAttr(item.to) +
          '" placeholder="MM/YYYY or Present">'
      );
      var reasonF = fieldGroup(
        "Reason for Leaving <span aria-hidden=\"true\">*</span>",
        '<input type="text" data-field="reason" value="' + escapeAttr(item.reason) + '">'
      );
      var cmvF = fieldGroup(
        "Did you operate a CMV for this employer? <span aria-hidden=\"true\">*</span>",
        '<select data-field="operated_cmv"><option value="">Select</option><option value="Yes"' +
          (item.operated_cmv === "Yes" ? " selected" : "") +
          '>Yes</option><option value="No"' +
          (item.operated_cmv === "No" ? " selected" : "") +
          ">No</option></select>"
      );
      var fmcsrF = fieldGroup(
        "Subject to FMCSRs while employed here?",
        '<select data-field="subject_fmcsr"><option value="">Select</option><option value="Yes"' +
          (item.subject_fmcsr === "Yes" ? " selected" : "") +
          '>Yes</option><option value="No"' +
          (item.subject_fmcsr === "No" ? " selected" : "") +
          ">No</option></select>"
      );
      var safetyF = fieldGroup(
        "Safety-sensitive DOT job subject to alcohol/controlled substances testing (49 CFR Part 40)?",
        '<select data-field="safety_sensitive"><option value="">Select</option><option value="Yes"' +
          (item.safety_sensitive === "Yes" ? " selected" : "") +
          '>Yes</option><option value="No"' +
          (item.safety_sensitive === "No" ? " selected" : "") +
          ">No</option></select>"
      );

      var row1 = el("div", "form__row");
      row1.appendChild(nameF);
      row1.appendChild(phoneF);
      var row2 = el("div", "form__row");
      row2.appendChild(posF);
      row2.appendChild(cmvF);
      var row3 = el("div", "form__row");
      row3.appendChild(fromF);
      row3.appendChild(toF);
      var row4 = el("div", "form__row");
      row4.appendChild(fmcsrF);
      row4.appendChild(safetyF);

      var card = makeCard(
        "Employer " + (index + 1),
        [row1, addrF, row2, row3, reasonF, row4],
        function () {
          if (employers.length <= 1) return;
          employers.splice(index, 1);
          renderEmployers();
        }
      );
      bindCardFields(card, item);
      employersList.appendChild(card);
    });
  }

  function addEmployer() {
    if (employers.length >= MAX_EMPLOYERS) return;
    employers.push({
      name: "",
      phone: "",
      address: "",
      position: "",
      from: "",
      to: "",
      reason: "",
      operated_cmv: "",
      subject_fmcsr: "",
      safety_sensitive: "",
    });
    renderEmployers();
  }

  document.getElementById("add-employer").addEventListener("click", addEmployer);
  addEmployer();

  /* License denial / suspension toggles ------------------------------------ */
  function bindYesNo(name, wrapId, detailsId) {
    var wrap = document.getElementById(wrapId);
    var details = document.getElementById(detailsId);
    form.querySelectorAll('input[name="' + name + '"]').forEach(function (radio) {
      radio.addEventListener("change", function () {
        var yes = form.querySelector('input[name="' + name + '"]:checked');
        var show = yes && yes.value === "yes";
        wrap.hidden = !show;
        if (details) details.required = !!show;
        if (!show && details) details.value = "";
      });
    });
  }
  bindYesNo("license_denied", "license_denied_wrap", "license_denied_details");
  bindYesNo("license_suspended", "license_suspended_wrap", "license_suspended_details");

  /* Validation / submit ---------------------------------------------------- */
  function syncHiddenJson() {
    document.getElementById("licenses_json").value = JSON.stringify(licenses);
    document.getElementById("accidents_json").value = JSON.stringify(
      accidentsNone && accidentsNone.checked ? [] : accidents
    );
    document.getElementById("violations_json").value = JSON.stringify(
      violationsNone && violationsNone.checked ? [] : violations
    );
    document.getElementById("employment_history_json").value = JSON.stringify(employers);
  }

  function validateClient() {
    var requiredIds = [
      "first_name",
      "last_name",
      "email",
      "phone",
      "date_of_birth",
      "ssn",
      "street",
      "city",
      "state",
      "postal",
      "previous_addresses",
      "application_type",
      "position",
      "start_date",
      "exp_summary",
      "employment_gaps",
      "printed_name",
      "signature_date",
    ];
    for (var i = 0; i < requiredIds.length; i++) {
      var elReq = form.elements.namedItem(requiredIds[i]);
      if (!elReq || !String(elReq.value || "").trim()) {
        if (elReq && elReq.focus) elReq.focus();
        return "Please complete all required fields before submitting.";
      }
    }

    var emailEl = form.elements.namedItem("email");
    if (emailEl && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(emailEl.value).trim())) {
      emailEl.focus();
      return "Please enter a valid email address.";
    }

    var ssn = String(form.elements.namedItem("ssn").value || "").replace(/\D/g, "");
    if (ssn.length !== 9) {
      form.elements.namedItem("ssn").focus();
      return "Please enter a valid 9-digit Social Security Number.";
    }

    if (!licenses.length || licenses.some(function (L) {
      return !String(L.state || "").trim() || !String(L.number || "").trim() || !String(L.expiration || "").trim();
    })) {
      return "Please complete at least one driver license entry (state, number, expiration).";
    }

    if (!(accidentsNone && accidentsNone.checked)) {
      if (!accidents.length) {
        return "Add accident history or check NONE.";
      }
      if (
        accidents.some(function (A) {
          return (
            !String(A.date || "").trim() ||
            !String(A.nature || "").trim() ||
            !String(A.fatalities || "").trim() ||
            !String(A.injuries || "").trim()
          );
        })
      ) {
        return "Please complete all accident fields, or check NONE.";
      }
    }

    if (!(violationsNone && violationsNone.checked)) {
      if (!violations.length) {
        return "Add traffic conviction/violation history or check NONE.";
      }
      if (
        violations.some(function (V) {
          return (
            !String(V.date || "").trim() ||
            !String(V.violation || "").trim() ||
            !String(V.state || "").trim()
          );
        })
      ) {
        return "Please complete all violation fields, or check NONE.";
      }
    }

    var denied = form.querySelector('input[name="license_denied"]:checked');
    var suspended = form.querySelector('input[name="license_suspended"]:checked');
    if (!denied || !suspended) {
      return "Please answer the license denial and suspension/revocation questions.";
    }
    if (denied.value === "yes" && !String(form.license_denied_details.value || "").trim()) {
      form.license_denied_details.focus();
      return "Please explain the license denial.";
    }
    if (
      suspended.value === "yes" &&
      !String(form.license_suspended_details.value || "").trim()
    ) {
      form.license_suspended_details.focus();
      return "Please explain the license suspension or revocation.";
    }

    if (!employers.length) {
      return "Please add at least one employer.";
    }
    if (
      employers.some(function (E) {
        return (
          !String(E.name || "").trim() ||
          !String(E.address || "").trim() ||
          !String(E.position || "").trim() ||
          !String(E.from || "").trim() ||
          !String(E.to || "").trim() ||
          !String(E.reason || "").trim() ||
          !String(E.operated_cmv || "").trim()
        );
      })
    ) {
      return "Please complete required fields for each employer entry.";
    }

    var acks = [
      "ack_english",
      "ack_work_auth",
      "ack_drug_test",
      "ack_safety_history",
      "ack_certify",
    ];
    for (var a = 0; a < acks.length; a++) {
      var box = form.elements.namedItem(acks[a]);
      if (!box || !box.checked) {
        if (box && box.focus) box.focus();
        return "Please confirm all required acknowledgments before submitting.";
      }
    }

    if (!hasStroke || !signatureInput || !signatureInput.value) {
      if (canvas && canvas.focus) canvas.focus();
      return "Please sign the application before submitting.";
    }

    if (resumeInput && resumeInput.files && resumeInput.files[0]) {
      var file = resumeInput.files[0];
      if (!ALLOWED_EXT.test(file.name)) {
        return "Resume must be a PDF or Word document (.pdf, .doc, .docx).";
      }
      if (file.size > MAX_RESUME_BYTES) {
        return "Resume must be 3 MB or smaller.";
      }
    }

    return "";
  }

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    showStatus("", false);
    statusEl.hidden = true;

    syncHiddenJson();
    var error = validateClient();
    if (error) {
      showStatus(error, true);
      return;
    }

    if (startedInput && !startedInput.value) {
      startedInput.value = String(Date.now() - 4000);
    }

    var data = new FormData(form);
    if (signatureInput && signatureInput.value) {
      data.set("signature_data", signatureInput.value);
    }
    syncHiddenJson();
    data.set("licenses_json", document.getElementById("licenses_json").value);
    data.set("accidents_json", document.getElementById("accidents_json").value);
    data.set("violations_json", document.getElementById("violations_json").value);
    data.set(
      "employment_history_json",
      document.getElementById("employment_history_json").value
    );

    setSubmitting(true);
    fetch("/api/dot-cdl-application", {
      method: "POST",
      body: data,
      credentials: "same-origin",
      headers: { Accept: "application/json" },
    })
      .then(function (res) {
        return res.json().then(function (body) {
          return { status: res.status, body: body || {} };
        });
      })
      .then(function (result) {
        if (result.body && result.body.ok) {
          showStatus(
            result.body.message ||
              "Your DOT/CDL application was submitted successfully. Thank you for applying.",
            false
          );
          form.reset();
          licenses = [];
          accidents = [];
          violations = [];
          employers = [];
          addLicense();
          addEmployer();
          renderAccidents();
          renderViolations();
          sizeCanvas();
          if (startedInput) startedInput.value = String(Date.now());
          if (signatureDate) {
            var t = new Date();
            signatureDate.value =
              t.getFullYear() +
              "-" +
              String(t.getMonth() + 1).padStart(2, "0") +
              "-" +
              String(t.getDate()).padStart(2, "0");
          }
          return;
        }
        showStatus(
          (result.body && result.body.error) ||
            "Submission failed. Please try again or call (575) 941-3311.",
          true
        );
      })
      .catch(function () {
        showStatus(
          "Network error. Please check your connection and try again, or call (575) 941-3311.",
          true
        );
      })
      .then(function () {
        setSubmitting(false);
      });
  });
})();
