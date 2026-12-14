(function () {
  "use strict";

  var form = document.getElementById("non-dot-application-form");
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

  if (startedInput) {
    startedInput.value = String(Date.now());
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
    return {
      x: src.clientX - rect.left,
      y: src.clientY - rect.top,
    };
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
      // Keep signature if possible by not resizing mid-entry unless empty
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

  function validateClient() {
    var requiredIds = [
      "first_name",
      "last_name",
      "email",
      "phone",
      "street",
      "city",
      "state",
      "postal",
      "position",
      "referral",
      "desired_pay",
      "pay_type",
      "start_date",
      "education",
      "qualifications",
      "employer_current",
      "reference_info",
      "printed_name",
    ];

    for (var i = 0; i < requiredIds.length; i++) {
      var el = form.elements.namedItem(requiredIds[i]);
      if (!el || !String(el.value || "").trim()) {
        if (el && el.focus) el.focus();
        return "Please complete all required fields before submitting.";
      }
    }

    var emailEl = form.elements.namedItem("email");
    if (emailEl && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(emailEl.value).trim())) {
      emailEl.focus();
      return "Please enter a valid email address.";
    }

    var acks = [
      "ack_english",
      "ack_work_auth",
      "ack_drug_test",
      "ack_background",
      "ack_terms",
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

    var error = validateClient();
    if (error) {
      showStatus(error, true);
      return;
    }

    if (startedInput && !startedInput.value) {
      startedInput.value = String(Date.now() - 4000);
    }

    var data = new FormData(form);
    // Ensure signature is present even if canvas redraw timing lagged
    if (signatureInput && signatureInput.value) {
      data.set("signature_data", signatureInput.value);
    }

    setSubmitting(true);
    fetch("/api/non-dot-application", {
      method: "POST",
      body: data,
      credentials: "same-origin",
      headers: {
        Accept: "application/json",
      },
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
              "Your Non-DOT application was submitted successfully. Thank you for applying.",
            false
          );
          form.reset();
          sizeCanvas();
          if (startedInput) startedInput.value = String(Date.now());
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
