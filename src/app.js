/* Browser UI for the meeting-notes action item extractor. */
(function () {
  "use strict";

  const SAMPLE = `Date: 2026-12-07
Rahul will send the revised budget by Friday.
Priya to book the venue tomorrow.
Someone needs to update the website.
Amit will share the draft by Wednesday and the final by next Friday.
Neha to submit the report by 15 Dec, kickoff is on 10 Dec.
Sara will review the slides ASAP.
We completed the survey last week.`;

  const $ = (id) => document.getElementById(id);
  const notes = $("notes");
  const meetingDate = $("meeting-date");
  const attendees = $("attendees");
  const tbody = $("results-body");
  const summary = $("summary");
  const error = $("input-error");
  const dateNotice = $("date-notice");
  let tasks = [];
  let meetingDateWasEdited = false;

  function localToday() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  }

  function parseLocalDate(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "")) return null;
    const [year, month, day] = value.split("-").map(Number);
    const date = new Date(year, month - 1, day);
    return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day ? date : null;
  }

  function findDateInNotes(text) {
    const match = text.match(/^\s*Date\s*:\s*(\d{4}-\d{2}-\d{2})\s*$/im);
    return match && parseLocalDate(match[1]) ? match[1] : null;
  }

  function escapeHTML(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, (char) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[char]);
  }

  function formatDate(value) {
    if (!value) return "No deadline";
    const date = parseLocalDate(value);
    return date ? new Intl.DateTimeFormat(undefined, { year: "numeric", month: "short", day: "numeric" }).format(date) : value;
  }

  function flagBadges(task) {
    const badges = [];
    if (task.flags.includes("no_owner")) badges.push('<span class="badge badge-owner">Unassigned</span>');
    if (task.flags.includes("multiple_dates")) badges.push('<span class="badge badge-multiple">Multiple dates</span>');
    if (task.flags.includes("ambiguous_date")) badges.push('<span class="badge badge-review">Ambiguous date</span>');
    if (task.flags.includes("vague_deadline")) badges.push('<span class="badge badge-review">Vague deadline</span>');
    if (task.flags.includes("no_deadline")) badges.push('<span class="badge badge-review">No deadline</span>');
    return badges.join(" ");
  }

  function render() {
    if (!tasks.length) {
      tbody.innerHTML = '<tr class="empty-row"><td colspan="5">No action items found. Try adding clearer action phrases such as “will send” or “please review”.</td></tr>';
      summary.textContent = "0 tasks found.";
      $("copy-button").disabled = true;
      $("csv-button").disabled = true;
      return;
    }
    const unassigned = tasks.filter((task) => task.flags.includes("no_owner")).length;
    const review = tasks.filter((task) => task.flags.some((flag) => ["ambiguous_date", "vague_deadline", "no_deadline"].includes(flag))).length;
    summary.textContent = `${tasks.length} task${tasks.length === 1 ? "" : "s"} · ${unassigned} unassigned · ${review} need${review === 1 ? "s" : ""} review`;
    tbody.innerHTML = tasks.map((task, index) => `<tr>
      <td class="row-number">${index + 1}</td>
      <td><div class="task-text">${escapeHTML(task.task || "(task details unclear)")}</div><div class="badges">${flagBadges(task)}</div></td>
      <td>${escapeHTML(task.owner)}</td>
      <td>${escapeHTML(formatDate(task.deadline))}</td>
      <td class="original-text">${escapeHTML(task.originalSentence)}</td>
    </tr>`).join("");
    $("copy-button").disabled = false;
    $("csv-button").disabled = false;
  }

  function extract() {
    error.hidden = true;
    dateNotice.textContent = "";
    if (!notes.value.trim()) {
      tasks = [];
      render();
      error.textContent = "Paste meeting notes first.";
      error.hidden = false;
      return;
    }
    let date = parseLocalDate(meetingDate.value);
    if (!meetingDateWasEdited || !meetingDate.value) {
      const detected = findDateInNotes(notes.value);
      if (detected) {
        meetingDate.value = detected;
        date = parseLocalDate(detected);
        dateNotice.textContent = `Meeting date detected from notes: ${detected}.`;
      }
    }
    if (!date) {
      if (!findDateInNotes(notes.value)) {
        meetingDate.value = localToday();
        date = parseLocalDate(meetingDate.value);
        dateNotice.textContent = "No valid meeting date was set; using today.";
      }
    }
    const attendeeNames = attendees.value.split(",").map((name) => name.trim()).filter(Boolean);
    tasks = window.Extractor.extractTasks(notes.value, date, window.CONFIG, attendeeNames);
    render();
  }

  function toTSV() {
    const rows = [["#", "Task", "Owner", "Deadline", "Original sentence", "Flags"]];
    tasks.forEach((task, index) => rows.push([index + 1, task.task, task.owner, task.deadline || "", task.originalSentence, task.flags.join(", ")]));
    return rows.map((row) => row.map((value) => String(value == null ? "" : value).replace(/[\t\r\n]+/g, " ")).join("\t")).join("\n");
  }

  function toCSV() {
    const rows = [["#", "Task", "Owner", "Deadline", "Original sentence", "Flags"]];
    tasks.forEach((task, index) => rows.push([index + 1, task.task, task.owner, task.deadline || "", task.originalSentence, task.flags.join(", ")]));
    return rows.map((row) => row.map((value) => `"${String(value == null ? "" : value).replace(/"/g, '""')}"`).join(",")).join("\r\n");
  }

  $("extract-button").addEventListener("click", extract);
  $("sample-button").addEventListener("click", () => {
    notes.value = SAMPLE;
    meetingDate.value = "";
    meetingDateWasEdited = false;
    dateNotice.textContent = "Sample notes loaded. The meeting date will be detected when you extract.";
    error.hidden = true;
    notes.focus();
  });
  meetingDate.addEventListener("change", () => { meetingDateWasEdited = true; });
  $("copy-button").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(toTSV());
      summary.textContent = `${tasks.length} tasks · table copied to clipboard.`;
    } catch (_) {
      const helper = document.createElement("textarea");
      helper.value = toTSV();
      document.body.appendChild(helper);
      helper.select();
      document.execCommand("copy");
      helper.remove();
      summary.textContent = `${tasks.length} tasks · table copied to clipboard.`;
    }
  });
  $("csv-button").addEventListener("click", () => {
    const blob = new Blob(["\uFEFF" + toCSV()], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "meeting-action-items.csv";
    link.click();
    URL.revokeObjectURL(url);
  });
  meetingDate.value = localToday();
})();
