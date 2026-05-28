import type { VercelRequest, VercelResponse } from "@vercel/node";
import Anthropic from "@anthropic-ai/sdk";
import { loadWorkbook, workbookToText } from "../lib/excel.js";

const MODEL = process.env.ANTHROPIC_MODEL ?? "claude-opus-4-8";
const MAX_QUESTION_LENGTH = 2000;

function buildSystemPrompt(sheetText: string): string {
  return [
    "You are a data analyst assistant. You answer questions strictly about the",
    "spreadsheet data provided below. Follow these rules:",
    "",
    "- Base every answer only on the data given. Do not invent rows, columns, or values.",
    "- If the data does not contain the answer, say so plainly and explain what is missing.",
    "- When you compute totals, averages, counts, or other aggregates, show the figures",
    "  you used so the user can check your work.",
    "- Prefer concise answers. Use a small markdown table when it makes the answer clearer.",
    "- Refer to columns and sheets by their exact names.",
    "",
    "Here is the spreadsheet data, rendered as CSV per sheet:",
    "",
    sheetText,
  ].join("\n");
}

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    res.status(405).json({ error: "Method not allowed. Use POST." });
    return;
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    res.status(500).json({
      error: "Server is not configured: ANTHROPIC_API_KEY is missing.",
    });
    return;
  }

  // Vercel parses JSON bodies automatically, but guard against string bodies too.
  let body: unknown = req.body;
  if (typeof body === "string") {
    try {
      body = JSON.parse(body);
    } catch {
      res.status(400).json({ error: "Request body must be valid JSON." });
      return;
    }
  }

  const question = (body as { question?: unknown })?.question;
  if (typeof question !== "string" || question.trim().length === 0) {
    res.status(400).json({ error: "Provide a non-empty 'question' string." });
    return;
  }
  if (question.length > MAX_QUESTION_LENGTH) {
    res.status(400).json({
      error: `Question is too long (max ${MAX_QUESTION_LENGTH} characters).`,
    });
    return;
  }

  let sheetText: string;
  try {
    const workbook = loadWorkbook();
    sheetText = workbookToText(workbook);
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : "Failed to read the spreadsheet.",
    });
    return;
  }

  const client = new Anthropic({ apiKey });

  try {
    const response = await client.messages.create({
      model: MODEL,
      max_tokens: 4096,
      thinking: { type: "adaptive" },
      // The sheet data is identical across requests, so cache it: subsequent
      // questions reuse the cached prefix at ~10% of the input cost.
      system: [
        {
          type: "text",
          text: buildSystemPrompt(sheetText),
          cache_control: { type: "ephemeral" },
        },
      ],
      messages: [{ role: "user", content: question.trim() }],
    });

    const answer = response.content
      .filter((block): block is Anthropic.TextBlock => block.type === "text")
      .map((block) => block.text)
      .join("\n")
      .trim();

    res.status(200).json({
      answer: answer || "No answer was generated.",
      model: response.model,
      usage: {
        input_tokens: response.usage.input_tokens,
        output_tokens: response.usage.output_tokens,
        cache_read_input_tokens: response.usage.cache_read_input_tokens ?? 0,
      },
    });
  } catch (err) {
    if (err instanceof Anthropic.APIError) {
      const status = err.status ?? 502;
      res.status(status).json({ error: `Claude API error: ${err.message}` });
      return;
    }
    res.status(500).json({
      error: err instanceof Error ? err.message : "Unexpected error contacting the model.",
    });
  }
}
