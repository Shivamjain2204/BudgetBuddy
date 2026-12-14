// Supabase Edge Function: ai-assistant
// Two jobs:
//   1) action "scan"    -> read a bill/receipt photo and return amount, category, note, date
//   2) action "summary" -> look at the month's numbers and return short money tips
//
// The Claude API key stays here on the server (as a Supabase secret), never inside the app.
// Deploy:  npx supabase functions deploy ai-assistant --project-ref <your-project-id>
// Secret:  npx supabase secrets set ANTHROPIC_API_KEY=sk-ant-... --project-ref <your-project-id>

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const MODEL = Deno.env.get('AI_MODEL') ?? 'claude-haiku-5-5';

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

async function askClaude(content: unknown[], maxTokens = 800): Promise<string> {
  const apiKey = Deno.env.get('ANTHROPIC_API_KEY');
  if (!apiKey) throw new Error('ANTHROPIC_API_KEY secret is not set on Supabase.');

  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: maxTokens,
      messages: [{ role: 'user', content }],
    }),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`AI request failed (${res.status}): ${text.slice(0, 300)}`);
  }
  const data = await res.json();
  return (data.content ?? [])
    .filter((b: { type: string }) => b.type === 'text')
    .map((b: { text: string }) => b.text)
    .join('\n');
}

// Pull the first {...} block out of the model's reply
function extractJson(text: string) {
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) throw new Error('Could not read the bill. Try a clearer photo.');
  return JSON.parse(match[0]);
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Use POST' }, 405);

  try {
    const body = await req.json();

    if (body.action === 'scan') {
      const { imageBase64, mediaType = 'image/jpeg', categories = [], today } = body;
      if (!imageBase64) return json({ error: 'imageBase64 is required' }, 400);

      const prompt = `You are reading a bill or receipt photo for an Indian budgeting app.
Return ONLY a JSON object, no other text, in this shape:
{"amount": number, "category": string, "note": string, "date": "YYYY-MM-DD" or null}
Rules:
- amount: the final total paid, in rupees, as a plain number.
- category: pick the closest one from this list exactly: ${JSON.stringify(categories)}
- note: a short label like the shop or restaurant name (max 40 characters).
- date: the bill date if you can read it, else null. Today is ${today ?? 'unknown'}.
If this is not a bill, return {"amount": 0, "category": "Other", "note": "Not a bill", "date": null}.`;

      const text = await askClaude([
        { type: 'image', source: { type: 'base64', media_type: mediaType, data: imageBase64 } },
        { type: 'text', text: prompt },
      ]);
      return json(extractJson(text));
    }

    if (body.action === 'summary') {
      const { data } = body;
      if (!data) return json({ error: 'data is required' }, 400);

      const prompt = `You are a friendly money coach inside an Indian budgeting app.
Here is the user's data for ${data.month} (amounts in rupees):
${JSON.stringify(data, null, 2)}

Write a short summary in simple, friendly English:
- 1 line on how the month is going overall.
- 3 short, practical tips based on the biggest spending categories.
Use "₹" for money. Use plain text with "• " bullets. Max 90 words. No headings.`;

      const text = await askClaude([{ type: 'text', text: prompt }], 500);
      return json({ summary: text.trim() });
    }

    return json({ error: 'Unknown action' }, 400);
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : String(e) }, 500);
  }
});
