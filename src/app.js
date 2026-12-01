// src/app.js
(function () {
  const dateInput = document.getElementById("meeting-date");
  const attendeesInput = document.getElementById("attendees-input");
  const notesInput = document.getElementById("notes-input");
  const statusMsg = document.getElementById("status-msg");
  const extractBtn = document.getElementById("extract-btn");
  const sampleBtn = document.getElementById("sample-btn");
  const clearBtn = document.getElementById("clear-btn");
  const copyBtn = document.getElementById("copy-btn");
  const csvBtn = document.getElementById("csv-btn");
  const summaryLine = document.getElementById("summary-line");
  const resultsBody = document.getElementById("results-body");

  let currentRows = [];

  // Default meeting date to today in YYYY-MM-DD local format
  function getTodayISO() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  dateInput.value = getTodayISO();

  // Auto-detect "Date: 3 Dec 2026" line in meeting notes
  notesInput.addEventListener("input", () => {
    const firstLines = notesInput.value.split("\n").slice(0, 5).join("\n");
    const dateLineMatch = firstLines.match(/^\s*Date\s*:\s*(.+)$/im);
    if (dateLineMatch && window.DateResolver) {
      const hits = window.DateResolver.resolveDates(
        dateLineMatch[1].trim(),
        dateInput.value || getTodayISO(),
        window.CONFIG || {}
      );
      if (hits.length > 0 && hits[0].iso) {
        dateInput.value = hits[0].iso;
      }
    }
  });

  function showMessage(text, isInfo = false) {
    statusMsg.textContent = text;
    statusMsg.className = isInfo ? "status-msg info" : "status-msg";
  }

  function escapeHTML(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function runExtraction() {
    const notes = notesInput.value.trim();
    const meetingDate = dateInput.value;

    if (!notes) {
      showMessage("Please paste or type some meeting notes first.");
      return;
    }

    if (!meetingDate || !/^\d{4}-\d{2}-\d{2}$/.test(meetingDate)) {
      showMessage("Please select a valid meeting date.");
      return;
    }

    const [y, m, d] = meetingDate.split("-").map(Number);
    const checkDate = new Date(y, m - 1, d);
    if (
      checkDate.getFullYear() !== y ||
      checkDate.getMonth() !== m - 1 ||
      checkDate.getDate() !== d
    ) {
      showMessage("Invalid calendar date selected.");
      return;
    }

    showMessage("");

    const attendees = attendeesInput.value
      .split(",")
      .map((name) => name.trim())
      .filter(Boolean);

    const config = window.CONFIG || {};
    const extractorObj = window.Extractor;

    if (!extractorObj || typeof extractorObj.extractTasks !== "function") {
      showMessage("Error: Extractor module not loaded. Check script order.");
      return;
    }

    const rawTasks = extractorObj.extractTasks(notes, meetingDate, config, attendees);
    renderTable(rawTasks);
  }

  function renderTable(tasks) {
    currentRows = [];
    resultsBody.innerHTML = "";

    if (!Array.isArray(tasks) || tasks.length === 0) {
      resultsBody.innerHTML =
        '<tr class="empty-row"><td colspan="5">No actionable tasks found in these notes.</td></tr>';
      summaryLine.textContent = "0 tasks · 0 unassigned";
      copyBtn.disabled = true;
      csvBtn.disabled = true;
      return;
    }

    let unassignedCount = 0;

    tasks.forEach((item, idx) => {
      const flags = Array.isArray(item.flags) ? item.flags : [];
      const isUnassigned =
        flags.includes("no_owner") ||
        !item.owner ||
        item.owner.toLowerCase() === "unassigned";

      if (isUnassigned) unassignedCount++;

      // Resolve deadline from item.deadline or fallback to item.allDates
      let deadlineDisplay = item.deadline || "";
      let needsDateReview = flags.includes("invalid_date") || flags.includes("needs_review");

      if (!deadlineDisplay && Array.isArray(item.allDates) && item.allDates.length > 0) {
        const primary = item.allDates[0];
        deadlineDisplay = primary.iso || primary.raw || "";
        if (primary.needsReview) needsDateReview = true;
      }

      if (!deadlineDisplay) {
        deadlineDisplay = needsDateReview ? "Needs review" : "No deadline";
      }

      const badges = [];
      if (isUnassigned) {
        badges.push('<span class="badge badge-unassigned">Unassigned</span>');
      }
      if (needsDateReview) {
        badges.push('<span class="badge badge-review">Check Date</span>');
      }
      if (flags.includes("multi_date") || (Array.isArray(item.allDates) && item.allDates.length > 1)) {
        badges.push('<span class="badge badge-multi">Multi-date</span>');
      }

      const rowObj = {
        index: idx + 1,
        task: item.task || "",
        owner: item.owner || "Unassigned",
        deadline: deadlineDisplay,
        original: item.originalSentence || ""
      };
      currentRows.push(rowObj);

      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td>${rowObj.index}</td>
        <td>${escapeHTML(rowObj.task)}</td>
        <td>${escapeHTML(rowObj.owner)}${isUnassigned ? badges[0] : ""}</td>
        <td>${escapeHTML(rowObj.deadline)}${badges.filter((b) => !b.includes("badge-unassigned")).join("")}</td>
        <td class="orig-sentence">${escapeHTML(rowObj.original)}</td>
      `;
      resultsBody.appendChild(tr);
    });

    const taskWord = tasks.length === 1 ? "task" : "tasks";
    summaryLine.textContent = `${tasks.length} ${taskWord} · ${unassignedCount} unassigned`;
    copyBtn.disabled = false;
    csvBtn.disabled = false;
  }

  // Load sample meeting notes
  sampleBtn.addEventListener("click", () => {
    dateInput.value = "2026-12-07";
    attendeesInput.value = "Rahul, Priya, Sneha, Aman";
    notesInput.value = [
      "Date: 2026-12-07",
      "- Rahul will finalize the API contract by Friday.",
      "- Priya: I'll update the UI mockups tomorrow and send them to the team.",
      "- Someone needs to fix the login bug by EOD.",
      "- Sneha and Aman should prepare the demo deck before 15 Dec.",
      "- We already completed the database migration yesterday."
    ].join("\n");
    showMessage("");
    runExtraction();
  });

  // Clear all inputs and output
  clearBtn.addEventListener("click", () => {
    notesInput.value = "";
    attendeesInput.value = "";
    dateInput.value = getTodayISO();
    currentRows = [];
    resultsBody.innerHTML =
      '<tr class="empty-row"><td colspan="5">Paste notes on the left and click <strong>Extract</strong>.</td></tr>';
    summaryLine.textContent = "0 tasks · 0 unassigned";
    copyBtn.disabled = true;
    csvBtn.disabled = true;
    showMessage("");
  });

  // Copy table as tab-separated values
  copyBtn.addEventListener("click", async () => {
    if (currentRows.length === 0) return;
    const header = ["#", "Task", "Owner", "Deadline", "Original sentence"].join("\t");
    const lines = currentRows.map((r) =>
      [r.index, r.task, r.owner, r.deadline, r.original].join("\t")
    );
    const tsv = [header, ...lines].join("\n");

    try {
      await navigator.clipboard.writeText(tsv);
      showMessage("Table copied to clipboard!", true);
      setTimeout(() => showMessage(""), 2500);
    } catch (err) {
      showMessage("Clipboard copy failed. Try Download CSV.");
    }
  });

  // Download table as CSV file
  csvBtn.addEventListener("click", () => {
    if (currentRows.length === 0) return;
    const escCSV = (val) => `"${String(val).replace(/"/g, '""')}"`;
    const header = ["#", "Task", "Owner", "Deadline", "Original sentence"].map(escCSV).join(",");
    const lines = currentRows.map((r) =>
      [r.index, r.task, r.owner, r.deadline, r.original].map(escCSV).join(",")
    );
    const csvContent = [header, ...lines].join("\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `action-items-${dateInput.value || "export"}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  });

  extractBtn.addEventListener("click", runExtraction);
})();