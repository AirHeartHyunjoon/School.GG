export default async function handler(req, res) {
  const { ep, ...params } = req.query;
  const KEY = process.env.NEIS_API_KEY;
  const BASE = 'https://' + 'open.neis.go.kr/hub';

  const query = new URLSearchParams({ KEY, Type: 'json', ...params });
  const response = await fetch(`${BASE}/${ep}?${query}`);
  const data = await response.json();

  res.status(200).json(data);
}
