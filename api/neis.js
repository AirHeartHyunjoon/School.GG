const ALLOWED_ENDPOINTS = new Set([
  'schoolInfo',
  'mealServiceDietInfo',
  'SchoolSchedule'
]);

export default async function handler(req, res) {
  const { ep, ...params } = req.query;
  const KEY = process.env.NEIS_API_KEY;

  if (!KEY) {
    return res.status(500).json({ error: 'NEIS_API_KEY가 설정되지 않았습니다.' });
  }

  if (!ep || !ALLOWED_ENDPOINTS.has(ep)) {
    return res.status(400).json({ error: '허용되지 않은 요청입니다.' });
  }

  try {
    const baseUrl = `https://open.neis.go.kr/hub/${ep}`;
    const query = new URLSearchParams({ KEY, Type: 'json', ...params });
    const response = await fetch(`${baseUrl}?${query}`);

    if (!response.ok) {
      return res.status(response.status).json({ error: 'NEIS API 응답 오류' });
    }

    const data = await response.json();
    return res.status(200).json(data);
  } catch (err) {
    return res.status(500).json({ error: '서버에서 데이터를 가져오는 중 오류가 발생했습니다.' });
  }
}
