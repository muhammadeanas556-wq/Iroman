// Vercel Serverless Proxy for Gemini AI Tactical Battle Director
// Reads GEMINI_API_KEY strictly from Vercel Environment Variables (never exposed to browser bundle).
export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })
  const apiKey = process.env.GEMINI_API_KEY
  if (!apiKey) return res.status(503).json({ error: 'GEMINI_API_KEY not configured on server' })

  try {
    const snap = req.body || {}
    const prompt = `You are the AI Tactical Battle Director for an Avengers 3D city war game. Battlefield state: ${JSON.stringify(snap)}. Return ONLY compact JSON with: squadOrder ("FOCUS_TITAN"|"FLANK_SURROUND"|"PROTECT_PLAYER"|"AGGRESSIVE_PUSH"), monsterStrategy ("COORDINATED_SIEGE"|"PINCER_FLANK"|"TITAN_RAMPAGE"|"SWARM_PRESSURE"), difficultyScale (number 0.85..1.30), callout (short 6-10 word radio callout).`
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(apiKey)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.4, maxOutputTokens: 120, responseMimeType: 'application/json' }
      })
    })
    if (!r.ok) return res.status(502).json({ error: 'Upstream Gemini error' })
    const data = await r.json()
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}'
    return res.status(200).json(JSON.parse(text))
  } catch (e) {
    return res.status(500).json({ error: 'Director fallback active' })
  }
}
