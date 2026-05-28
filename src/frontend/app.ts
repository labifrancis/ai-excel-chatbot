/**
 * Front-end logic for the Excel AI Agent.
 * Compiled to public/app.js by `npm run build` (tsconfig.frontend.json).
 */

interface SheetInfo {
  name: string;
  columns: string[];
  rowCount: number;
}

interface InfoResponse {
  totalRows: number;
  sheets: SheetInfo[];
}

interface AskResponse {
  answer: string;
  model: string;
  usage: {
    input_tokens: number;
    output_tokens: number;
    cache_read_input_tokens: number;
  };
}

const form = document.getElementById("ask-form") as HTMLFormElement;
const input = document.getElementById("question") as HTMLTextAreaElement;
const submitBtn = document.getElementById("submit-btn") as HTMLButtonElement;
const answerEl = document.getElementById("answer") as HTMLDivElement;
const statusEl = document.getElementById("status") as HTMLParagraphElement;
const sheetsEl = document.getElementById("sheets") as HTMLDivElement;
const examplesEl = document.getElementById("examples") as HTMLDivElement;

const EXAMPLE_QUESTIONS = [
  "Summarize what this spreadsheet contains.",
  "Which row has the highest value, and by how much?",
  "What is the total and average of the main numeric column?",
  "Are there any missing or unusual values?",
];

/** Minimal, safe markdown rendering (escape first, then a few inline rules). */
function renderMarkdown(text: string): string {
  const escaped = text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

  return escaped
    .replace(/```([\s\S]*?)```/g, (_m, code: string) => `<pre><code>${code.trim()}</code></pre>`)
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\*([^*]+)\*/g, "<em>$1</em>")
    .replace(/\n/g, "<br />");
}

function setBusy(busy: boolean): void {
  submitBtn.disabled = busy;
  input.disabled = busy;
  submitBtn.textContent = busy ? "Thinking…" : "Ask";
}

async function loadInfo(): Promise<void> {
  try {
    const res = await fetch("/api/info");
    if (!res.ok) throw new Error(`Status ${res.status}`);
    const data = (await res.json()) as InfoResponse;

    if (data.sheets.length === 0) {
      sheetsEl.textContent = "No sheets found in the workbook.";
      return;
    }

    sheetsEl.innerHTML = data.sheets
      .map(
        (s) => `
          <div class="sheet-card">
            <h3>${escapeHtml(s.name)}</h3>
            <p class="muted">${s.rowCount} rows</p>
            <p class="cols">${s.columns.map(escapeHtml).join(", ")}</p>
          </div>`,
      )
      .join("");
  } catch {
    sheetsEl.innerHTML = `<p class="muted">Could not load sheet info. The API may not be running yet.</p>`;
  }
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function renderExamples(): void {
  examplesEl.innerHTML = EXAMPLE_QUESTIONS.map(
    (q) => `<button type="button" class="chip">${escapeHtml(q)}</button>`,
  ).join("");

  examplesEl.querySelectorAll<HTMLButtonElement>(".chip").forEach((btn) => {
    btn.addEventListener("click", () => {
      input.value = btn.textContent ?? "";
      input.focus();
    });
  });
}

async function ask(question: string): Promise<void> {
  setBusy(true);
  statusEl.textContent = "";
  answerEl.classList.add("loading");
  answerEl.textContent = "";

  try {
    const res = await fetch("/api/ask", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question }),
    });

    const data = (await res.json()) as Partial<AskResponse> & { error?: string };

    if (!res.ok) {
      throw new Error(data.error ?? `Request failed with status ${res.status}`);
    }

    answerEl.innerHTML = renderMarkdown(data.answer ?? "");
    if (data.usage) {
      const cached = data.usage.cache_read_input_tokens > 0 ? " · cache hit" : "";
      statusEl.textContent = `${data.model} · ${data.usage.input_tokens} in / ${data.usage.output_tokens} out${cached}`;
    }
  } catch (err) {
    answerEl.innerHTML = `<span class="error">${escapeHtml(
      err instanceof Error ? err.message : "Something went wrong.",
    )}</span>`;
  } finally {
    answerEl.classList.remove("loading");
    setBusy(false);
  }
}

form.addEventListener("submit", (e) => {
  e.preventDefault();
  const question = input.value.trim();
  if (question.length === 0) return;
  void ask(question);
});

// Submit on Cmd/Ctrl+Enter for convenience.
input.addEventListener("keydown", (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
    form.requestSubmit();
  }
});

renderExamples();
void loadInfo();
