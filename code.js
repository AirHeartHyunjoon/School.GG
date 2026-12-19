const fetchNeis = (ep, params) => fetch(`/api/neis?${new URLSearchParams({ ep, ...params })}`).then(r => r.json());

const ALLERGIES = [
  '1.난류', '2.우유', '3.메밀', '4.땅콩', '5.대두', '6.밀',
  '7.고등어', '8.게', '9.새우', '10.돼지고기', '11.복숭아', '12.토마토',
  '13.아황산류', '14.호두', '15.닭고기', '16.쇠고기', '17.오징어', '18.조개류'
];

const EXCLUDE_EVENTS = ['토요휴업일', '일요휴업일', '겨울방학'];
let lastMealRows = [];

// 한국 로컬 시간 기준 YYYYMMDD 변환 함수
// DOM 요소 캐싱
const DOM = {
  allergyBox: null,
  schoolInput: null,
  eduSelect: null,
  status: null,
  schoolList: null,
  resultArea: null,
  schoolInfo: null,
  mealInfo: null,
  schedInfo: null
};

// NEIS API 호출 헬퍼
const fetchNeis = async (ep, params = {}) => {
  const query = new URLSearchParams({ ep, ...params });
  const res = await fetch(`/api/neis?${query}`);
  if (!res.ok) throw new Error('API 네트워크 오류');
  return res.json();
};

// 날짜 유틸리티
const getLocalYMD = (addDays = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + addDays);
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}${month}${day}`;
};

// 8자리 날짜(YYYYMMDD)를 YYYY.MM.DD. 형식으로 변환
const formatDotDate = ymd => `${ymd.slice(0, 4)}.${ymd.slice(4, 6)}.${ymd.slice(6, 8)}.`;
const formatDotDate = (ymd) => `${ymd.slice(0, 4)}.${ymd.slice(4, 6)}.${ymd.slice(6, 8)}`;

window.onload = async () => {
  const box = document.getElementById('allergyBox');
  box.innerHTML = ALLERGIES.map((item, idx) =>
    `<label><input type="checkbox" value="${idx + 1}" onchange="renderMeals()">${item}</label>`
  ).join('');

  const sData = await fetchNeis('schoolInfo', { SCHUL_NM: '명인중학교', ATPT_OFCDC_SC_CODE: 'J10' });
  const defaultSchool = sData.schoolInfo?.[1]?.row?.[0];
  if (defaultSchool) getWeeklyData(defaultSchool);
// UI 상태 제어 헬퍼
const setUIState = ({ statusText = '', showStatus = false, showList = false, showResult = false }) => {
  DOM.status.textContent = statusText;
  DOM.status.classList.toggle('hidden', !showStatus);
  DOM.schoolList.classList.toggle('hidden', !showList);
  DOM.resultArea.classList.toggle('hidden', !showResult);
};

// 초기화
window.addEventListener('DOMContentLoaded', async () => {
  // DOM 캐싱 할당
  DOM.allergyBox = document.getElementById('allergyBox');
  DOM.schoolInput = document.getElementById('schoolInput');
  DOM.eduSelect = document.getElementById('eduSelect');
  DOM.status = document.getElementById('status');
  DOM.schoolList = document.getElementById('schoolList');
  DOM.resultArea = document.getElementById('resultArea');
  DOM.schoolInfo = document.getElementById('schoolInfo');
  DOM.mealInfo = document.getElementById('mealInfo');
  DOM.schedInfo = document.getElementById('schedInfo');

  // 알레르기 체크박스 렌더링
  DOM.allergyBox.innerHTML = ALLERGIES.map((item, idx) => `
    <label>
      <input type="checkbox" value="${idx + 1}"> ${item}
    </label>
  `).join('');

  // 이벤트 위임으로 알레르기 체크 감지 (개별 onchange 제거)
  DOM.allergyBox.addEventListener('change', (e) => {
    if (e.target.matches('input[type="checkbox"]')) renderMeals();
  });

  // 기본 학교 로드
  try {
    const sData = await fetchNeis('schoolInfo', { SCHUL_NM: '명인중학교', ATPT_OFCDC_SC_CODE: 'J10' });
    const defaultSchool = sData?.schoolInfo?.[1]?.row?.[0];
    if (defaultSchool) await getWeeklyData(defaultSchool);
  } catch (err) {
    console.error('기본 학교 조회 실패:', err);
  }
});

// 학교 검색
async function searchSchool() {
  const name = document.getElementById('schoolInput').value.trim();
  const name = DOM.schoolInput.value.trim();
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
  setUIState({ statusText: 'Loading...', showStatus: true });

  try {
    const params = { SCHUL_NM: name, pSize: 50 };
    if (DOM.eduSelect.value) params.ATPT_OFCDC_SC_CODE = DOM.eduSelect.value;

    const sData = await fetchNeis('schoolInfo', params);
    const schools = sData?.schoolInfo?.[1]?.row || [];

    if (schools.length === 0) {
      return setUIState({ statusText: '검색 결과가 없습니다.', showStatus: true });
    }
    if (schools.length === 1) {
      return await getWeeklyData(schools[0]);
    }

    setUIState({
      statusText: `총 ${schools.length}개의 학교가 검색되었습니다.`,
      showStatus: true,
      showList: true
    });

    // DocumentFragment로 리플로우 최소화
    const fragment = document.createDocumentFragment();
    schools.forEach((school) => {
      const btn = document.createElement('button');
      btn.className = 'school-btn';
      btn.textContent = `${school.SCHUL_NM} (${school.ATPT_OFCDC_SC_NM}) - ${school.ORG_RDNMA}`;
      btn.onclick = () => {
        DOM.schoolList.classList.add('hidden');
        getWeeklyData(school);
      };
      fragment.appendChild(btn);
    });

    DOM.schoolList.innerHTML = '';
    DOM.schoolList.appendChild(fragment);
  } catch (err) {
    setUIState({ statusText: '학교 검색 중 오류가 발생했습니다.', showStatus: true });
  }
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
  if (!lastMealRows.length) {
    DOM.mealInfo.textContent = '급식 데이터 없음';
    return;
  }

  // Set을 사용하여 검색 성능 O(1) 확보
  const checkedSet = new Set(
    Array.from(DOM.allergyBox.querySelectorAll('input:checked'), (el) => el.value)
  );

  const meals = lastMealRows.map((m) => {
    const dishes = m.DDISH_NM
      .split('<br/>')
      .filter((dish) => {
        const match = dish.match(/\(([0-9.]+)\)/);
        if (!match) return true;
        const nums = match[1].split('.').filter(Boolean);
        return !nums.some((n) => checkedSet.has(n));
      })
      .map((dish) => dish.replace(/\(([0-9.]+)\)/g, (_, nums) => ` (${nums.replace(/\.$/, '')})`))
      .join('\n');

    return `${formatDotDate(m.MLSV_YMD)}\n${dishes || '먹을 수 있는 메뉴 없음'}`;
  }).join('\n\n');

  DOM.mealInfo.textContent = meals;
}

// 주간 급식 및 학사일정 조회
async function getWeeklyData(school) {
  const statusEl = document.getElementById('status');
  const resultArea = document.getElementById('resultArea');

  statusEl.textContent = 'Loading...';
  statusEl.classList.remove('hidden');
  resultArea.classList.add('hidden');
  setUIState({ statusText: 'Loading...', showStatus: true });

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
  try {
    const [mData, schData] = await Promise.all([
      fetchNeis('mealServiceDietInfo', { ...baseParams, MLSV_FROM_YMD: fromYMD, MLSV_TO_YMD: toYMD }),
      fetchNeis('SchoolSchedule', { ...baseParams, AA_FROM_YMD: fromYMD, AA_TO_YMD: monthToYMD })
    ]);

    DOM.schoolInfo.textContent = [
      `학교명: ${school.SCHUL_NM} (${school.SCHUL_KND_SC_NM} / ${school.FOND_SC_NM})`,
      `주소: ${school.ORG_RDNMA}`,
      `전화: ${school.ORG_TELNO}`,
      `홈페이지: ${school.HMPG_ADRES}`
    ].join('\n');

    lastMealRows = mData?.mealServiceDietInfo?.[1]?.row || [];
    renderMeals();

    const schedRows = schData?.SchoolSchedule?.[1]?.row || [];
    const scheds = schedRows
      .filter((s) => !EXCLUDE_EVENTS.some((word) => s.EVENT_NM.includes(word)))
      .map((s) => `${formatDotDate(s.AA_YMD)}\n${s.EVENT_NM}`)
      .join('\n\n') || '학사일정 데이터 없음';

    DOM.schedInfo.textContent = scheds;
    setUIState({ showResult: true });
  } catch (err) {
    setUIState({ statusText: '데이터를 불러오는 중 오류가 발생했습니다.', showStatus: true });
  }
}}
