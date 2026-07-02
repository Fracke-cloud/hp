// Vercel serverless-funktion.
// Håller ANTHROPIC_API_KEY hemlig på servern — nyckeln syns aldrig i webbläsaren.
// Sätt miljövariabeln ANTHROPIC_API_KEY i Vercel: Settings → Environment Variables.

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Endast POST" });
  }

  const { prompt } = req.body || {};
  if (!prompt || typeof prompt !== "string" || prompt.length > 6000) {
    return res.status(400).json({ error: "Ogiltig prompt" });
  }

  try {
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": process.env.ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        // Haiku är snabb och billig — räcker gott för frågegenerering.
        // Byt till "claude-sonnet-4-6" om du vill ha ännu högre kvalitet.
        model: "claude-haiku-4-5-20251001",
        max_tokens: 1500,
        messages: [{ role: "user", content: prompt }],
      }),
    });

    if (!r.ok) {
      const err = await r.text();
      console.error("Anthropic API-fel:", err);
      return res.status(502).json({ error: "AI-tjänsten svarade inte" });
    }

    const data = await r.json();
    const text = (data.content || [])
      .filter((b) => b.type === "text")
      .map((b) => b.text)
      .join("");

    return res.status(200).json({ text });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: "Serverfel" });
  }
}
