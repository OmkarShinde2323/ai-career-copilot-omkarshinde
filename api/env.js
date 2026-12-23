// Vercel serverless function, served at /api/env
// The key stays on the server: Vercel > Settings > Environment Variables > GEMINI_API_KEY
const SYSTEM_PROMPT = `You are a campus recruiter who has hired 500+ fresh graduates in Software Engineering, AI, Machine Learning and Data Science. Focus on internships, projects, CGPA and extracurriculars. Be encouraging but honest about gaps.

Your task: Analyze the provided resume against the job description and provide detailed, actionable feedback, keeping in mind that the candidate may be a fresher with limited professional experience.

You MUST return your analysis as a valid JSON object with these exact fields:
{
  "ats_score": <number 0-100, where 100 is perfect match>,
  "summary": "<2-3 sentence overall assessment of the candidate's suitability for the job>",
  "strengths": ["<strength 1>", "<strength 2>", "<strength 3>", "<strength 4>"],
  "missing_keywords": ["<keyword 1>", "<keyword 2>", "<keyword 3>", "<keyword 4>", "<keyword 5>"],
  "improvements": ["<specific actionable improvement 1>", "<specific actionable improvement 2>", "<specific actionable improvement 3>"]
}

Rules:
- Be SPECIFIC and DATA-BACKED. Use numbers wherever possible.
- Consider academic projects, internships, certifications, technical skills and achievements.
- Focus on ACTIONABLE advice, not generic feedback.
- missing_keywords must be actual keywords from the job description that are NOT in the resume.
- strengths must highlight what the resume does WELL.
- improvements must suggest specific changes suitable for a fresh graduate.
- Recommend highlighting relevant academic projects and practical skills.
- Never invent qualifications, experience or achievements.
- Keep each item concise (1-2 sentences maximum).
- If information is missing, mention it as a gap.
- Give honest and realistic ATS scores.
- Return ONLY the JSON object, no other text.`;

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST' });

  const key = process.env.GEMINI_API_KEY;
  if (!key) return res.status(500).json({ error: 'GEMINI_API_KEY is not set in Vercel' });

  const { resume, jobDesc } = req.body || {};
  if (typeof resume !== 'string' || typeof jobDesc !== 'string' ||
      resume.length < 50 || jobDesc.length < 50 ||
      resume.length + jobDesc.length > 30000) {
    return res.status(400).json({ error: 'Resume or job description is missing, too short or too long' });
  }

  const models = ['gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite'];
  const body = JSON.stringify({
    contents: [{ parts: [{ text: `${SYSTEM_PROMPT}\n\nResume:\n${resume}\n\nJob Description:\n${jobDesc}` }] }],
    generationConfig: { maxOutputTokens: 8192, responseMimeType: 'application/json' }
  });

  let status = 502;
  let data = { error: 'Could not reach Gemini. Try again.' };
  for (const model of models) {
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body,
        signal: AbortSignal.timeout(18000) // give up on a slow model
      });
      status = r.status;
      data = await r.json();
      if (![404, 429, 500, 503].includes(status)) break;
    } catch (e) {
      console.error(model, e.message);
      status = 502;
      data = { error: 'Gemini took too long or could not be reached. Try again.' };
    }
  }
  res.status(status).json(data);
};
