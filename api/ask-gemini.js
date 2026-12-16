// =========================================================================
// Vercel Serverless Function: /api/ask-gemini
// Menerima pertanyaan pengguna + konteks sensor real-time, lalu menghasilkan
// jawaban dari Gemini API. Secret GEMINI_API_KEY dibaca dari environment
// variable (Vercel / .env lokal), TIDAK pernah diekspos ke client.
// =========================================================================

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed. Gunakan POST.' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.error('[ask-gemini] GEMINI_API_KEY belum di-set di environment.');
    return res.status(500).json({ error: 'GEMINI_API_KEY belum dikonfigurasi.' });
  }

  try {
    const { question, sensorContext } = req.body || {};

    if (!question || typeof question !== 'string' || !question.trim()) {
      return res.status(400).json({ error: 'Pertanyaan tidak boleh kosong.' });
    }

    const prompt = buildPrompt(question.trim(), sensorContext);
    const answer = await callGemini(apiKey, prompt);

    return res.status(200).json({ answer });
  } catch (err) {
    console.error('[ask-gemini] Error:', err);
    return res.status(500).json({ error: 'Gagal menghasilkan jawaban dari AI.' });
  }
};

function buildPrompt(question, ctx) {
  const c = ctx || {};
  return [
    'Kamu adalah TerraSense AI, asisten agronomi untuk sistem penyiraman otomatis tanaman akuarium (aquascape/terarium).',
    'Jawablah dalam Bahasa Indonesia yang ramah, ringkas, dan berlandaskan data sensor berikut.',
    '',
    'DATA SENSOR REAL-TIME:',
    `- Jenis tanaman: ${c.plant_type ?? 'Tidak diketahui'}`,
    `- Kelembapan tanah: ${c.soil_moisture ?? '?'}%`,
    `- Suhu udara: ${c.air_temp ?? '?'}°C`,
    `- Kelembapan udara: ${c.air_humidity ?? '?'}%`,
    `- Tekanan udara: ${c.pressure ?? '?'} hPa`,
    `- Status pompa air: ${c.pump_status ?? '?'}`,
    `- Batas penyiraman target (web): ${c.target_threshold ?? '?'}%`,
    `- Batas yang diterapkan ESP32: ${c.applied_threshold ?? '?'}%`,
    '',
    'Aturan jawaban:',
    '- Gunakan format markdown ringan: **tebal** untuk angka penting, bullet "-" untuk daftar.',
    '- Jika nilai sensor tidak tersedia (tanda "?"), sebutkan bahwa data belum terbaca.',
    '- Berikan saran perawatan konkret bila relevan.',
    '- Tidak perlu selalu menampilkan data saat ini, hanya tampilkan jika ditanya langsung.',
    '- Jawab dengan singkat saja jika memang pertanyaan dari pengguna adalah pertanyaan yang ringan.',
    '- Selalu cek jam saat ini dan lihat log terkahir pompa menyala jika ingin menjawab tentang pompa.',
    '',
    `PERTANYAAN PENGGUNA: ${question}`,
  ].join('\n');
}

async function callGemini(apiKey, prompt) {
  const model = process.env.GEMINI_MODEL || 'gemini-1.5-flash';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.4,
        maxOutputTokens: 700,
      },
    }),
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Gemini API HTTP ${response.status}: ${body.slice(0, 300)}`);
  }

  const data = await response.json();
  const answer = data?.candidates?.[0]?.content?.parts?.map((p) => p.text).join('') ?? '';

  if (!answer) {
    throw new Error('Respons Gemini kosong.');
  }

  return answer.trim();
}