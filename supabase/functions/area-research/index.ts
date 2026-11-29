// Supabase Edge Function: look up public deer and turkey harvest data for the county
// around a hunting spot (state wildlife agency reports and local news) using Claude with
// web search. Part of the optional AI upgrade; the Anthropic API key stays in Supabase secrets.
import Anthropic from 'npm:@anthropic-ai/sdk@1.14.0';
import { createClient } from 'npm:@supabase/supabase-js@2.119.2';

const TIERS = {
  basic: { model: 'claude-haiku-5-5', searches: 4 },
  pro: { model: 'claude-opus-5-5', searches: 8 },
} as const;
type Tier = keyof typeof TIERS;

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const SYSTEM = `You research public hunting harvest data for a hunting-forecast app.
Given a location (coordinates and a place name), find the county (or deer management unit) it is in, then search the web for the most recent official numbers from that state's wildlife agency, plus reputable local news.
Find, for the most recent completed season:
- total deer harvest in that county/unit, and the antlered (bucks) vs antlerless split
- the county/unit land area in square miles
- the % change vs the previous season or 5-year average
- size: record-book (Boone & Crockett, Pope & Young) entries or big-buck news → trophy "high", "average" or "low"; null if unknown
- disease: chronic wasting disease (CWD) zone → "cwd"; a recent hemorrhagic disease (EHD/bluetongue) die-off → "ehd"; "none" if checked and none; null if unknown
- spring turkey harvest for the county and its % change
Rules: Only report numbers you found in a source. Use null for anything you couldn't find. Never estimate or invent a number. Prefer state agency sources over news. Include every source URL you used.
Finish your reply with exactly one JSON object in a \`\`\`json code block with these keys:
{"county": string, "state": string, "season": string, "harvest": number|null, "antlered": number|null, "antlerless": number|null, "areaSqMi": number|null, "trendPct": number|null, "trophy": "low"|"average"|"high"|null, "disease": "none"|"cwd"|"ehd"|null, "turkeyHarvest": number|null, "turkeyTrendPct": number|null, "notes": string (2-4 short sentences a hunter would care about: herd trends, buck size, news, regulation changes), "sources": [{"title": string, "url": string}]}`;

function lastJson(text: string): unknown {
  const fenced = [...text.matchAll(/```(?:json)?\s*([\s\S]*?)```/g)].map((m) => m[1]);
  for (const c of fenced.reverse()) {
    try {
      return JSON.parse(c);
    } catch {
      /* try the next */
    }
  }
  const start = text.lastIndexOf('{"county"');
  if (start >= 0) {
    try {
      return JSON.parse(text.slice(start, text.lastIndexOf('}') + 1));
    } catch {
      /* fall through */
    }
  }
  return null;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const apiKey = Deno.env.get('ANTHROPIC_API_KEY');
  if (!apiKey) return json({ error: 'ANTHROPIC_API_KEY secret is not set in Supabase' }, 500);

  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  });
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user) return json({ error: 'Not signed in' }, 401);

  let body: { tier?: string; lat?: number; lon?: number; name?: string; county?: string; state?: string };
  try {
    body = await req.json();
  } catch {
    return json({ error: 'Invalid JSON body' }, 400);
  }
  const lat = Number(body.lat);
  const lon = Number(body.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return json({ error: 'Invalid location' }, 400);
  const tier: Tier = body.tier === 'basic' ? 'basic' : 'pro';
  const name = String(body.name ?? '').slice(0, 120);
  const hint = [body.county, body.state].filter(Boolean).map((s) => String(s).slice(0, 60)).join(', ');
  const today = new Date().toISOString().slice(0, 10);

  const tools = [{ type: 'web_search_20260209' as const, name: 'web_search' as const, max_uses: TIERS[tier].searches, user_location: { type: 'approximate' as const, country: 'US' } }];
  const question = `Today is ${today}. Hunting spot: "${name}" at ${lat.toFixed(4)}, ${lon.toFixed(4)}${hint ? ` (county: ${hint})` : ''}. Find the public harvest data.`;
  const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: 'user', content: question }];

  const client = new Anthropic({ apiKey });
  try {
    let response: Anthropic.Beta.BetaMessage | null = null;
    for (let i = 0; i < 4; i++) {
      const request = { model: TIERS[tier].model, max_tokens: 16000, output_config: { effort: 'low' as const }, system: SYSTEM, tools, messages };
      response =
        tier === 'pro'
          ? await client.beta.messages.create({ ...request, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' })
          : await client.beta.messages.create(request);
      if (response.stop_reason !== 'pause_turn') break;
      // The server's search loop paused; send its work back so it resumes where it stopped.
      messages.splice(1, messages.length - 1, { role: 'assistant', content: response.content as Anthropic.Beta.BetaContentBlockParam[] });
    }
    if (!response) return json({ error: 'No result returned' }, 502);
    if (response.stop_reason === 'refusal') return json({ error: "The lookup couldn't be completed" }, 422);
    const text = response.content
      .filter((b) => b.type === 'text')
      .map((b) => (b.type === 'text' ? b.text : ''))
      .join('');
    const data = lastJson(text);
    if (!data || typeof data !== 'object') return json({ error: 'No harvest data found; try again or enter it by hand' }, 502);
    return json({ area: data, model: response.model });
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return json({ error: 'Too many requests at once; try again in a minute' }, 429);
    if (e instanceof Anthropic.AuthenticationError) return json({ error: 'The Anthropic API key is invalid' }, 500);
    if (e instanceof Anthropic.APIError) return json({ error: `AI service error (${e.status})` }, 502);
    return json({ error: 'Unexpected error' }, 500);
  }
});
