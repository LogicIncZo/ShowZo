/**
 * plan.mjs — Plan generation using Zo /ask API
 * This file is imported by server.ts for the /api/plan endpoint.
 * It uses Zo's /ask API to convert a URL + scenario into a structured action plan.
 *
 * Note: Zo /ask structured output only supports flat scalar properties
 * (string/number/boolean), no nested objects or arrays. So we pass no
 * output_format and parse the JSON from the text response instead.
 */

const ZO_ASK_URL = "https://api.zo.computer/zo/ask";
const MODEL = "byok:b5700bd6-fca9-4aa2-9d31-bc9f5bb33bbc";

/**
 * Generate a walkthrough plan from a URL and scenario description.
 * @param {string} url - The target URL to walk through
 * @param {string} scenario - Natural language scenario description
 * @returns {Promise<{title: string, url: string, steps: Array, metadata?: Object}>}
 */
export async function generatePlan(url, scenario) {
  const authToken = process.env.ZO_CLIENT_IDENTITY_TOKEN || process.env.ZO_API_KEY;
  if (!authToken) {
    throw new Error("ZO_CLIENT_IDENTITY_TOKEN not set — cannot call Zo /ask API");
  }

  const prompt = `You are ShowZo, an agentic walkthrough video planner.

Given a URL and a user scenario, produce a structured action plan that an automated browser agent will execute.

URL: ${url}
Scenario: ${scenario}

Rules for the plan:
1. Start with a "navigate" action to open the URL.
2. Each step must be one of: navigate, click, type, scroll, wait, screenshot, hover, press
3. Include CSS selectors as targets where possible (e.g., "button:has-text('Sign In')", "#search-input", "a[href='/pricing']")
4. For "type" actions, include the text value to type.
5. For "scroll" actions, specify the pixel amount as a number.
6. For "wait" actions, specify milliseconds as a number.
7. Each step MUST have a narration string (1-2 sentences explaining what's happening).
8. Keep steps sequential and logical.
9. Limit to 12 steps maximum.
10. The final step should always be a screenshot or wait to capture the result.

Respond with ONLY valid JSON. No markdown fences. No extra text. Use this exact structure:
{
  "title": "Short descriptive title (max 60 chars)",
  "url": "${url}",
  "estimatedDuration": 30,
  "steps": [
    {
      "id": "1",
      "order": 1,
      "action": "navigate",
      "target": "${url}",
      "narration": "Navigate to the page"
    }
  ]
}`;

  const response = await fetch(ZO_ASK_URL, {
    method: "POST",
    headers: {
      "authorization": authToken,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      input: prompt,
      model_name: MODEL,
      // No output_format — Zo structured output only supports flat scalars
    }),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Zo /ask API error (${response.status}): ${text}`);
  }

  const result = await response.json();
  const outputText = result.output;

  // Parse JSON from the response — strip any markdown fences the LLM may add
  let cleaned = outputText.trim();
  if (cleaned.startsWith("```")) {
    cleaned = cleaned.replace(/^```(?:json)?\s*\n?/, "").replace(/\n?```\s*$/, "");
  }

  let plan;
  try {
    plan = JSON.parse(cleaned);
  } catch {
    // Try to find JSON object in the text
    const match = cleaned.match(/\{[\s\S]*\}/);
    if (match) {
      try { plan = JSON.parse(match[0]); } catch {}
    }
    if (!plan) {
      throw new Error("Zo returned invalid JSON: " + outputText.slice(0, 200));
    }
  }

  // Validate structure
  if (!plan || !plan.title || !Array.isArray(plan.steps) || plan.steps.length === 0) {
    throw new Error("Zo returned an invalid plan structure — missing title or steps");
  }

  // Ensure every step has required fields
  plan.steps = plan.steps.map((s, i) => ({
    id: s.id || String(i + 1),
    order: s.order ?? i + 1,
    action: s.action || "wait",
    target: s.target,
    value: s.value,
    narration: s.narration || `Step ${i + 1}: ${s.action}`,
  }));

  // Ensure first step is navigate
  if (plan.steps[0].action !== "navigate") {
    plan.steps.unshift({
      id: "0",
      order: 0,
      action: "navigate",
      target: url,
      narration: `Navigate to ${url}`,
    });
    plan.steps.forEach((s, i) => {
      s.id = String(i + 1);
      s.order = i + 1;
    });
  }

  return {
    title: plan.title,
    url: plan.url || url,
    steps: plan.steps,
    metadata: {
      estimatedDuration: plan.estimatedDuration || plan.steps.length * 5,
    },
  };
}
