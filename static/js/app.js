
const input = document.getElementById("documentInput");
const analyzeBtn = document.getElementById("analyzeBtn");
const fileRow = document.getElementById("fileRow");
const fileName = document.getElementById("fileName");
const progressWrap = document.getElementById("progressWrap");
const progressBar = document.getElementById("progressBar");
const progressText = document.getElementById("progressText");
const results = document.getElementById("results");
const dropzone = document.getElementById("dropzone");
const errorToast = document.getElementById("errorToast");

let selectedFile = null;
let extractedText = "";
let currentResult = null;

// Display errors
function showError(message) {
  errorToast.textContent = message;
  errorToast.hidden = false;
  setTimeout(() => errorToast.hidden = true, 6500);
}

// Update progress
function setProgress(percent, message) {
  progressWrap.hidden = false;
  progressBar.style.width = `${percent}%`;
  progressText.textContent = message;
}

// Safely create text elements
function safeText(tag, text, className) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  el.textContent = text || "";
  return el;
}

// Convert Gemini strings/objects into displayable text
function getDisplayText(item, preferredKeys = [], fallback = "") {
  if (typeof item === "string") {
    return item.trim() || fallback;
  }

  if (!item || typeof item !== "object") {
    return fallback;
  }

  if (Array.isArray(item)) {
    return item
      .map(value => getDisplayText(value))
      .filter(Boolean)
      .join(" / ") || fallback;
  }

  const values = [];

  // First check commonly used field names
  preferredKeys.forEach(key => {
    if (typeof item[key] === "string" && item[key].trim()) {
      values.push(item[key].trim());
    }
  });

  // Support language-specific fields such as step_en, step_te,
  // fact_en, fact_te, action_en, action_te, etc.
  const baseKeys = preferredKeys.map(key =>
    key.toLowerCase().replace(/_(en|te|english|telugu)$/, "")
  );

  Object.entries(item).forEach(([key, value]) => {
    const normalizedKey = key.toLowerCase();

    const matchesLanguageField = baseKeys.some(base =>
      normalizedKey === `${base}_en` ||
      normalizedKey === `${base}_te` ||
      normalizedKey === `${base}_english` ||
      normalizedKey === `${base}_telugu`
    );

    if (
      matchesLanguageField &&
      typeof value === "string" &&
      value.trim()
    ) {
      values.push(value.trim());
    }
  });

  // If no known field matched, use other meaningful text fields
  if (values.length === 0) {
    const ignored = [
      "quotation",
      "source_quote",
      "severity",
      "id",
      "type"
    ];

    Object.entries(item).forEach(([key, value]) => {
      if (
        !ignored.includes(key.toLowerCase()) &&
        typeof value === "string" &&
        value.trim()
      ) {
        values.push(value.trim());
      }
    });
  }

  return [...new Set(values)].join(" / ") || fallback;
}

// Get quotation from an object
function getQuotation(item) {
  if (!item || typeof item !== "object") return "";

  return item.quotation ||
    item.source_quote ||
    item.quote ||
    "";
}

// Select document
function chooseFile(file) {
  if (!file) return;

  const allowed = ["application/pdf", "image/png", "image/jpeg"];

  if (!allowed.includes(file.type)) {
    return showError("Please choose a PDF, PNG or JPG file.");
  }

  if (file.size > 10 * 1024 * 1024) {
    return showError("File is larger than 10 MB.");
  }

  selectedFile = file;
  fileName.textContent = file.name;
  fileRow.hidden = false;
  analyzeBtn.disabled = false;
  results.hidden = true;
}

input.addEventListener("change", () => {
  chooseFile(input.files[0]);
});

document.getElementById("removeFile").addEventListener("click", () => {
  selectedFile = null;
  extractedText = "";
  currentResult = null;
  input.value = "";
  fileRow.hidden = true;
  analyzeBtn.disabled = true;
  results.hidden = true;
});

// Drag and drop
["dragenter", "dragover"].forEach(evt => {
  dropzone.addEventListener(evt, e => {
    e.preventDefault();
    dropzone.classList.add("dragover");
  });
});

["dragleave", "drop"].forEach(evt => {
  dropzone.addEventListener(evt, e => {
    e.preventDefault();
    dropzone.classList.remove("dragover");
  });
});

dropzone.addEventListener("drop", e => {
  chooseFile(e.dataTransfer.files[0]);
});

// Extract document text
async function extractDocument(file) {
  if (file.type === "application/pdf") {
    setProgress(20, "Extracting text from PDF…");

    const form = new FormData();
    form.append("document", file);

    const response = await fetch("/api/extract-pdf", {
      method: "POST",
      body: form
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Could not read PDF.");
    }

    return data.text;
  }

  setProgress(25, "Reading photograph with OCR…");

  const result = await Tesseract.recognize(file, "eng+tel", {
    logger: m => {
      if (m.status === "recognizing text") {
        setProgress(
          25 + Math.round((m.progress || 0) * 35),
          "Reading text from photograph…"
        );
      }
    }
  });

  return result.data.text.trim();
}

// Analyze document
analyzeBtn.addEventListener("click", async () => {
  if (!selectedFile) return;

  analyzeBtn.disabled = true;

  try {
    extractedText = await extractDocument(selectedFile);

    if (extractedText.length < 30) {
      throw new Error(
        "Very little text was detected. Try a clearer image or a text-based PDF."
      );
    }

    setProgress(70, "Asking AI to explain the document…");

    console.time("Gemini Analysis Time");

    const response = await fetch("/api/analyze", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        text: extractedText,
        language: document.getElementById("languageSelect").value
      })
    });

    const data = await response.json();

    console.timeEnd("Gemini Analysis Time");

    if (!response.ok) {
      throw new Error(data.error || "Analysis failed.");
    }

    if (!data.result || typeof data.result !== "object") {
      throw new Error("AI returned an invalid response. Please try again.");
    }

    currentResult = data.result;

    console.log("GEMINI RESULT:", currentResult);
    console.log("CHECKLIST DATA:", currentResult.checklist);

    renderResults(currentResult);

    setProgress(100, "Your explanation is ready.");

    results.hidden = false;
    results.scrollIntoView({
      behavior: "smooth",
      block: "start"
    });

  } catch (error) {
    console.error("Analysis error:", error);
    showError(error.message);

  } finally {
    analyzeBtn.disabled = false;
  }
});

// Render AI results
function renderResults(data) {

  // Document type
  document.getElementById("documentType").textContent =
    data.document_type || "Official document";

  // Summary
  const summary = document.getElementById("summaryList");
  summary.replaceChildren();

  (Array.isArray(data.summary) ? data.summary : []).forEach(item => {
    const text = getDisplayText(
      item,
      ["text", "summary", "point", "content"],
      "Summary unavailable."
    );

    summary.append(safeText("li", text));
  });

  // Important facts
  const facts = document.getElementById("factsList");
  facts.replaceChildren();

  (Array.isArray(data.key_facts) ? data.key_facts : []).forEach(item => {

    const box = safeText("div", "", "fact-item");

    const factText = getDisplayText(
      item,
      [
        "fact", "value", "description", "detail",
        "fact_en", "fact_te",
        "value_en", "value_te",
        "description_en", "description_te"
      ],
      "The document doesn't say."
    );

    box.append(safeText("div", factText, "fact-value"));

    const quotation = getQuotation(item);

    if (quotation) {
      box.append(
        safeText("div", `Source: “${quotation}”`, "source-quote")
      );
    }

    facts.append(box);
  });

  // Next steps checklist
  const checklist = document.getElementById("checklist");
  checklist.replaceChildren();

  const checklistItems = Array.isArray(data.checklist)
    ? data.checklist
    : [];

  if (checklistItems.length === 0) {
    checklist.append(
      safeText(
        "p",
        "No next steps were identified. Please verify the document details.",
        "muted"
      )
    );
  }

  checklistItems.forEach(item => {

    const task = getDisplayText(
      item,
      [
        "step", "task", "action", "next_step",
        "instruction", "description", "label", "title",
        "step_en", "step_te",
        "task_en", "task_te",
        "action_en", "action_te",
        "next_step_en", "next_step_te",
        "instruction_en", "instruction_te",
        "description_en", "description_te",
        "label_en", "label_te",
        "title_en", "title_te"
      ],
      "Checklist item unavailable. Please review the document."
    );

    const label = safeText("label", "", "check-item");

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";

    label.append(
      checkbox,
      safeText("span", task)
    );

    checklist.append(label);

    const quotation = getQuotation(item);

    if (quotation) {
      checklist.append(
        safeText("div", `Source: “${quotation}”`, "source-quote")
      );
    }
  });

  // Risk warnings
  const warnings = document.getElementById("warningsList");
  warnings.replaceChildren();

  const riskWarnings = Array.isArray(data.risk_warnings)
    ? data.risk_warnings
    : [];

  if (riskWarnings.length === 0) {
    warnings.append(
      safeText(
        "p",
        "No unusual terms were identified by the AI. This does not guarantee that the document has no risks.",
        "muted"
      )
    );
  }

  riskWarnings.forEach(item => {

    const box = safeText("div", "", "warning-item");

    const warningText = getDisplayText(
      item,
      [
        "warning", "reason", "description", "term",
        "warning_en", "warning_te",
        "reason_en", "reason_te",
        "description_en", "description_te"
      ],
      "Review this term carefully."
    );

    if (typeof item === "object" && item !== null) {
      box.append(
        safeText(
          "div",
          item.severity
            ? `${item.severity} · ${item.term || "Review"}`
            : "Review",
          `severity ${item.severity === "high" ? "high" : ""}`
        )
      );
    }

    box.append(safeText("p", warningText));

    const quotation = getQuotation(item);

    if (quotation) {
      box.append(
        safeText("div", `Source: “${quotation}”`, "source-quote")
      );
    }

    warnings.append(box);
  });

  // Important note / Disclaimer
  document.getElementById("disclaimer").textContent =
    data.important_note ||
    "This is an AI-generated explanation, not legal, financial or medical advice. Verify important decisions with the issuing authority or a qualified professional.";

  // Limitations
  const limitations = Array.isArray(data.limitations)
    ? data.limitations
    : [];

  const limitationText = limitations
    .map(item => getDisplayText(item))
    .filter(Boolean)
    .join(" ");

  document.getElementById("limitations").textContent =
    `Limitations: ${limitationText ||
      "AI output may contain errors. Verify important information."}`;

  // Reset chat
  document.getElementById("chatMessages").replaceChildren(
    safeText(
      "div",
      "Ask a question about this document. The AI should quote the source.",
      "assistant-message"
    )
  );
}

// Document-based chat
document.getElementById("chatForm").addEventListener("submit", async e => {

  e.preventDefault();

  const questionInput = document.getElementById("chatQuestion");
  const question = questionInput.value.trim();

  if (!question || !extractedText) return;

  const messages = document.getElementById("chatMessages");

  messages.append(
    safeText("div", question, "user-message")
  );

  questionInput.value = "";

  const loading = safeText(
    "div",
    "Checking the document…",
    "assistant-message"
  );

  messages.append(loading);

  try {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        text: extractedText,
        question,
        language: document.getElementById("languageSelect").value
      })
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Could not answer.");
    }

    loading.textContent = data.answer || "No answer was returned.";

  } catch (error) {
    loading.textContent = error.message;
  }

  messages.scrollTop = messages.scrollHeight;
});
