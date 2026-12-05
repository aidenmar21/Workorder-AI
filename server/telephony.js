// Telephony provider abstraction. TELEPHONY_PROVIDER=simulated (default) | twilio.
// Twilio is used only when TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_FROM_NUMBER are all set;
// otherwise calls are SIMULATED and labeled as such. Approval checks happen in app.js BEFORE any provider is touched.

// SIMULATED vendor personas keyed by fake 555 numbers (used for the quote-comparison demo).
const PERSONAS = {
  '+15550101': {
    vendor_name: 'Simulated Vendor A — "Harbor Roofing Co." (SIMULATED)',
    price: 3000, availability: 'Can start next Monday; 1 day on site',
    inclusions: ['Remove and replace ~200 sq ft of failed membrane and flashing', 'Labor and materials', 'Debris removal'],
    exclusions: ['Access equipment (boom lift / scaffold) — to be provided by the school', 'Interior ceiling tile replacement'],
  },
  '+15550102': {
    vendor_name: 'Simulated Vendor B — "Back Bay Commercial Roofing" (SIMULATED)',
    price: 4500, availability: 'Can start in 8 business days; 1-2 days on site',
    inclusions: ['Remove and replace ~200 sq ft of failed membrane and flashing', 'Labor and materials', 'Access equipment (boom lift rental and operator) included', 'Debris removal', '2-year workmanship warranty'],
    exclusions: ['Interior ceiling tile replacement'],
  },
};

function normalize(num) {
  const digits = String(num || '').replace(/[^\d+]/g, '');
  if (!digits) return '';
  let d = digits.replace(/\+/g, '');
  if (d.length === 10) d = '1' + d;
  if (d.length === 7) d = '1' + d; // tolerate 555-0100 style test numbers
  return '+' + d;
}

function providerName() {
  const p = (process.env.TELEPHONY_PROVIDER || 'simulated').toLowerCase();
  const twilioReady = process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_FROM_NUMBER;
  return p === 'twilio' && twilioReady ? 'twilio' : 'simulated';
}

function status() {
  const requested = (process.env.TELEPHONY_PROVIDER || 'simulated').toLowerCase();
  const active = providerName();
  return { requested, active, simulated: active === 'simulated',
    note: active === 'simulated' ? 'No telephony credentials configured: calls are SIMULATED. Set TELEPHONY_PROVIDER=twilio plus TWILIO_* env vars to dial for real.' : 'Twilio configured: calls will dial for real.' };
}

const esc = s => String(s).replace(/[<>&]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c]));

// Places a call. For twilio, speaks the script and records the answer (quote capture then needs manual entry
// or a transcription webhook at PUBLIC_BASE_URL). For simulated, returns persona or Grok role-play output.
async function placeCall({ number, script, simulate }) {
  if (providerName() === 'twilio') {
    const sid = process.env.TWILIO_ACCOUNT_SID;
    const twiml = `<Response><Say>${esc(script.opening)}</Say>${script.questions.map(q => `<Say>${esc(q)}</Say><Pause length="6"/>`).join('')}<Say>${esc(script.closing)}</Say><Record maxLength="300"/></Response>`;
    const body = new URLSearchParams({ To: number, From: process.env.TWILIO_FROM_NUMBER, Twiml: twiml });
    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Calls.json`, {
      method: 'POST', body,
      headers: { Authorization: 'Basic ' + Buffer.from(`${sid}:${process.env.TWILIO_AUTH_TOKEN}`).toString('base64') },
    });
    const d = await res.json();
    if (!res.ok) throw new Error(`Twilio error ${res.status}: ${d.message}`);
    return { provider: 'twilio', simulated: false, provider_call_id: d.sid, result: null };
  }
  const persona = PERSONAS[number];
  if (persona) {
    return { provider: 'simulated', simulated: true, persona: true, result: {
      vendor_name: persona.vendor_name,
      transcript: [
        { speaker: 'Assistant', text: script.opening },
        ...script.questions.map(q => ({ speaker: 'Assistant', text: q })),
        { speaker: 'Vendor', text: `For that scope we'd be at $${persona.price.toLocaleString()}. That includes ${persona.inclusions.join('; ')}. It does not include ${persona.exclusions.join('; ')}. ${persona.availability}.` },
        { speaker: 'Assistant', text: script.closing },
      ],
      price: persona.price, quote_type: script.mode, inclusions: persona.inclusions, exclusions: persona.exclusions, availability: persona.availability,
    } };
  }
  const r = await simulate();
  return { provider: 'simulated', simulated: true, persona: false, grok_source: r.source, result: r.data };
}

module.exports = { placeCall, normalize, status, providerName, PERSONAS };
