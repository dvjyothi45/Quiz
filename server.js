import "dotenv/config";
import Anthropic from "@anthropic-ai/sdk";
import express from "express";
import { fileURLToPath } from "url";
import { dirname, join } from "path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const app = express();
const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

app.use(express.json());
app.use(express.static(join(__dirname, "public")));

const SYSTEM_PROMPT = `You are a quiz question generator. When given a topic and a number of questions, you generate high-quality multiple-choice quiz questions.

Rules:
- Each question must have exactly 4 answer choices labeled A, B, C, D
- Only one answer is correct
- Questions should be clear, educational, and varied in difficulty
- Avoid trick questions or ambiguous wording
- Return ONLY valid JSON — no extra text, no markdown fences

Output format (strict JSON):
{
  "questions": [
    {
      "question": "Question text here?",
      "choices": ["Choice A", "Choice B", "Choice C", "Choice D"],
      "correct": 0
    }
  ]
}

The "correct" field is the zero-based index of the correct answer (0=A, 1=B, 2=C, 3=D).`;

app.post("/api/generate-quiz", async (req, res) => {
  const { topic, count } = req.body;

  if (!topic || typeof topic !== "string" || topic.trim().length === 0) {
    return res.status(400).json({ error: "Topic is required." });
  }

  const numQuestions = Math.min(Math.max(parseInt(count) || 5, 5), 20);

  try {
    const response = await client.messages.create({
      model: "claude-haiku-4-5",
      max_tokens: 4096,
      system: [
        {
          type: "text",
          text: SYSTEM_PROMPT,
          cache_control: { type: "ephemeral" },
        },
      ],
      messages: [
        {
          role: "user",
          content: `Generate ${numQuestions} multiple-choice quiz questions about: ${topic.trim()}`,
        },
      ],
    });

    const raw = response.content.find((b) => b.type === "text")?.text ?? "";

    // Strip markdown code fences if the model wrapped the JSON
    const cleaned = raw.replace(/^```(?:json)?\s*/i, "").replace(/\s*```\s*$/, "").trim();

    let quiz;
    try {
      quiz = JSON.parse(cleaned);
    } catch {
      console.error("Raw response that failed to parse:\n", raw);
      return res.status(500).json({ error: "Failed to parse quiz response. Please try again." });
    }

    if (!Array.isArray(quiz.questions) || quiz.questions.length === 0) {
      return res.status(500).json({ error: "No questions generated. Please try a different topic." });
    }

    const cacheRead = response.usage?.cache_read_input_tokens ?? 0;
    res.json({
      questions: quiz.questions,
      cached: cacheRead > 0,
    });
  } catch (err) {
    console.error("Claude API error:", err.message);
    if (err instanceof Anthropic.AuthenticationError) {
      return res.status(401).json({ error: "Invalid API key. Set ANTHROPIC_API_KEY in your environment." });
    }
    if (err instanceof Anthropic.RateLimitError) {
      return res.status(429).json({ error: "Rate limit reached. Please wait a moment and try again." });
    }
    res.status(500).json({ error: "Something went wrong. Please try again." });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Quiz Generator running at http://localhost:${PORT}`);
  if (!process.env.ANTHROPIC_API_KEY) {
    console.warn("Warning: ANTHROPIC_API_KEY is not set.");
  }
});
