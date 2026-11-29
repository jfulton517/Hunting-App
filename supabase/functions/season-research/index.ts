// Supabase Edge Function: look up a state's deer and turkey season dates and legal hours from
// the state wildlife agency's regulations, using Claude with web search. Part of the optional
// AI upgrade; the Anthropic API key stays in Supabase secrets.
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

const SYSTEM = `You look up official hunting season dates for a hunting app.
Given a US state and a season year, search the web for that state's wildlife agency regulations (prefer the agency's own site or its official eRegulations guide) and find the GENERAL statewide dates (or the most widespread zone's dates if they vary by zone) for:
- whitetail deer archery season (all segments), muzzleloader season(s), and gun/firearm season(s) (rifle and shotgun)
- spring turkey season and fall turkey season (if any)
- legal shooting hours for deer and for spring turkey, as minutes before sunrise and minutes after sunset (use 0 for "until sunset"; use a negative number if hunting ends before sunset, e.g. 1 PM closing → null and mention it in notes)
- whether crossbows are allowed during the general archery season
Rules: Only report dates you found in a source. Never guess. If dates vary by zone or unit, give the most common zone and say which zones differ in "notes". Use YYYY-MM-DD dates. Split a season with a gap into separate entries.
Finish with exactly one JSON object in a \`\`\`json code block:
{"state": string, "year": string, "seasons": [{"kind": "archery"|"muzzleloader"|"gun"|"turkey_spring"|"turkey_fall", "start": "YYYY-MM-DD", "end": "YYYY-MM-DD", "crossbow": boolean|null, "note": string|null}], "legal": {"deerBefore": number|null, "deerAfter": number|null, "turkeyBefore": number|null, "turkeyAfter": number|null}, "notes": string (2-4 short sentences: zones, youth hunts, blaze orange, anything a hunter must know), "sources": [{"title": string, "url": string}]}`;

function lastJson(text: string): unknown {
  const fenced = [...text.matchAll(/```(?:json)?\s*([\s\S]*?)```/g)].map((m) => m[1]);
  for (const c of fenced.reverse()) {
    try {
      return JSON.parse(c);
    } catch {
      /* try the next */
    }
  }
  const start = text.lastIndexOf('{"state"');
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

  let body: { tier?: string; state?: string; name?: string; year?: string };
  try {
    body = await req.json();
  } catch {
    return json({ error: 'Invalid JSON body' }, 400);
  }
  const state = String(body.state ?? '').toUpperCase().slice(0, 2);
  if (!/^[A-Z]{2}$/.test(state)) return json({ error: 'Pick a state first' }, 400);
  const name = String(body.name ?? state).slice(0, 40);
  const year = String(body.year ?? '').slice(0, 9);
  const tier: Tier = body.tier === 'basic' ? 'basic' : 'pro';
  const today = new Date().toISOString().slice(0, 10);

  const tools = [{ type: 'web_search_20260209' as const, name: 'web_search' as const, max_uses: TIERS[tier].searches, user_location: { type: 'approximate' as const, country: 'US' } }];
  const question = `Today is ${today}. State: ${name} (${state}). Season year: ${year || 'the current or next upcoming season'}. Find the official deer and turkey season dates and legal hours.`;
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
    if (!data || typeof data !== 'object') return json({ error: 'No season dates found; try again or enter them by hand' }, 502);
    return json({ result: data, model: response.model });
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return json({ error: 'Too many requests at once; try again in a minute' }, 429);
    if (e instanceof Anthropic.AuthenticationError) return json({ error: 'The Anthropic API key is invalid' }, 500);
    if (e instanceof Anthropic.APIError) return json({ error: `AI service error (${e.status})` }, 502);
    return json({ error: 'Unexpected error' }, 500);
  }
});
