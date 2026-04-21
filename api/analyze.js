const Anthropic = require('@anthropic-ai/sdk');

module.exports = async function handler(req, res) {
    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Method not allowed' });
    }

    const { image, mimeType = 'image/jpeg' } = req.body || {};

    if (!image) {
        return res.status(400).json({ error: 'No image provided' });
    }

    const validTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
    const mediaType = validTypes.includes(mimeType) ? mimeType : 'image/jpeg';

    const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

    try {
        const response = await client.messages.create({
            model: 'claude-sonnet-4-6',
            max_tokens: 1024,
            messages: [{
                role: 'user',
                content: [
                    {
                        type: 'image',
                        source: { type: 'base64', media_type: mediaType, data: image }
                    },
                    {
                        type: 'text',
                        text: `Analyze this food image and respond ONLY with a valid JSON object — no markdown, no explanation, nothing else.

Required format:
{
  "meal": "descriptive name of the dish or foods visible",
  "emoji": "single most fitting food emoji",
  "calories": <integer estimate>,
  "serving": "estimated serving size, e.g. 1 plate ~450g",
  "macros": {
    "protein": "<number>g",
    "carbs": "<number>g",
    "fat": "<number>g"
  },
  "notes": "one short sentence about estimate confidence or key visible ingredients"
}

If no food is visible, return exactly: {"error": "No food detected in this image"}`
                    }
                ]
            }]
        });

        const raw = response.content[0].text.trim();
        const match = raw.match(/\{[\s\S]*\}/);
        if (!match) {
            return res.status(500).json({ error: 'Unexpected AI response format' });
        }

        const result = JSON.parse(match[0]);

        if (result.error) {
            return res.status(422).json({ error: result.error });
        }

        return res.status(200).json(result);
    } catch (err) {
        if (err instanceof SyntaxError) {
            return res.status(500).json({ error: 'Could not parse AI response' });
        }
        console.error('Analyze error:', err.message);
        return res.status(500).json({ error: 'Analysis failed. Please try again.' });
    }
};
