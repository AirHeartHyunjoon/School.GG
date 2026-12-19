const fetchNeis = (ep, params) => fetch(`/api/neis?${new URLSearchParams({ ep, ...params })}`).then(r => r.json());

// 나이스 공식 알레르기 18종 목록
const ALLERGIES = [
  '1.난류', '2.우유', '3.메밀', '4.땅콩', '5.대두', '6.밀',
  '7.고등어', '8.게', '9.새우', '10.돼지고기', '11.복숭아', '12.토마토',
  '13.아황산류', '14.호두', '15.닭고기', '16.쇠고기', '17.오징어', '18.조개류'
];

let lastMealRows = [];

// 한국 로컬 시간 기준 YYYYMMDD 변환 함수
const getLocalYMD = (addDays = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + addDays);
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
};

// 8자리 날짜(YYYYMMDD)를 YYYY.MM.DD. 형식으로 변환
const formatDotDate = ymd => `${ymd.slice(0, 4)}.${ymd.slice(4, 6)}.${ymd.slice(6, 8)}.`;

window.onload = async () => {
  const box = document.getElementById('allergyBox');
  box.innerHTML = ALLERGIES.map((item, idx) =>
    `<label><input type="checkbox" value="${idx + 1}" onchange="renderMeals()">${item}</label>`
  ).join('');

  const sData = await fetchNeis('schoolInfo', { SCHUL_NM: '명인중학교', ATPT_OFCDC_SC_CODE: 'J10' });
  const defaultSchool = sData.schoolInfo?.[1]?.row?.[0];
  if (defaultSchool) getWeeklyData(defaultSchool);
};

async function searchSchool() {
  const name = document.getElementById('schoolInput').value.trim();
  if (!name) return alert('학교명을 입력하세요.');

  const eduCode = document.getElementById('eduSelect').value;
  const statusEl = document.getElementById('status');
  const listEl = document.getElementById('schoolList');
  const resultArea = document.getElementById('resultArea');

  statusEl.textContent = 'Loading...';
  statusEl.classList.remove('hidden');
  listEl.classList.add('hidden');
  resultArea.classList.add('hidden');

  // 학교 정보 조회
  const params = { SCHUL_NM: name, pSize: 50 };
  if (eduCode) params.ATPT_OFCDC_SC_CODE = eduCode;

  const sData = await fetchNeis('schoolInfo', params);
  const schools = sData.schoolInfo?.[1]?.row;
  if (!schools || schools.length === 0) return void (statusEl.textContent = '검색 결과가 없습니다.');

  if (schools.length === 1) return void getWeeklyData(schools[0]);

  statusEl.textContent = `총 ${schools.length}개의 학교가 검색되었습니다.`;
  listEl.innerHTML = '';

  schools.forEach(school => {
    const btn = document.createElement('button');
    btn.className = 'school-btn';
    btn.textContent = `${school.SCHUL_NM} (${school.ATPT_OFCDC_SC_NM} · ${school.ORG_RDNMA})`;
    btn.onclick = () => {
      listEl.classList.add('hidden');
      getWeeklyData(school);
    };
    listEl.appendChild(btn);
  });

  listEl.classList.remove('hidden');
}

// 체크된 알레르기를 제외하고 급식 출력
function renderMeals() {
  const checked = Array.from(document.querySelectorAll('#allergyBox input:checked')).map(el => el.value);

  const meals = lastMealRows
    .map(m => {
      const dishes = m.DDISH_NM.split('<br/>')
        .filter(dish => {
          const match = dish.match(/\(([0-9.]+)\)/);
          if (!match) return true;
          const nums = match[1].split('.').filter(Boolean);
          return !nums.some(n => checked.includes(n));
        })
        .map(dish => dish.replace(/\(([0-9.]+)\)/g, (_, nums) => `(${nums.replace(/\.$/, '').replace(/\./g, ',')})`))
        .join(', ');

      return `[${formatDotDate(m.MLSV_YMD)}]\n${dishes || '먹을 수 있는 메뉴 없음'}`;
    })
    .join('\n\n') || '급식 데이터 없음';

  document.getElementById('mealInfo').textContent = meals;
}

async function getWeeklyData(school) {
  const statusEl = document.getElementById('status');
  const resultArea = document.getElementById('resultArea');

  statusEl.textContent = 'Loading...';
  statusEl.classList.remove('hidden');
  resultArea.classList.add('hidden');

  const { ATPT_OFCDC_SC_CODE, SD_SCHUL_CODE } = school;

  // 날짜 계산
  const fromYMD = getLocalYMD(0);
  const toYMD = getLocalYMD(7);
  const monthToYMD = getLocalYMD(30);
  const baseParams = { ATPT_OFCDC_SC_CODE, SD_SCHUL_CODE };

  // 급식&일정 출력
  const [mData, schData] = await Promise.all([
    fetchNeis('mealServiceDietInfo', { ...baseParams, MLSV_FROM_YMD: fromYMD, MLSV_TO_YMD: toYMD }),
    fetchNeis('SchoolSchedule', { ...baseParams, AA_FROM_YMD: fromYMD, AA_TO_YMD: monthToYMD })
  ]);

  // 결과 정리 및 출력
  const exclude = ['토요휴업일', '일요휴업일', '겨울방학'];
  const info = `학교명: ${school.SCHUL_NM} (${school.SCHUL_KND_SC_NM} / ${school.FOND_SC_NM})\n주소: ${school.ORG_RDNMA}\n전화: ${school.ORG_TELNO}\n홈페이지: ${school.HMPG_ADRES}`;

  lastMealRows = mData.mealServiceDietInfo?.[1]?.row || [];
  renderMeals();

  const scheds = schData.SchoolSchedule?.[1]?.row
    ?.filter(s => !exclude.some(word => s.EVENT_NM.includes(word)))
    .map(s => `[${formatDotDate(s.AA_YMD)}]\n${s.EVENT_NM}`)
    .join('\n\n') || '학사일정 데이터 없음';

  document.getElementById('schoolInfo').textContent = info;
  document.getElementById('schedInfo').textContent = scheds;

  statusEl.classList.add('hidden');
  resultArea.classList.remove('hidden');
}
