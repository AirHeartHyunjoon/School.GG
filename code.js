const ALLERGIES = [
  '1.난류', '2.우유', '3.메밀', '4.땅콩', '5.대두', '6.밀',
  '7.고등어', '8.게', '9.새우', '10.돼지고기', '11.복숭아', '12.토마토',
  '13.아황산류', '14.호두', '15.닭고기', '16.쇠고기', '17.오징어', '18.조개류'
];

const EXCLUDE_EVENTS = ['토요휴업일', '일요휴업일', '겨울방학', '여름방학'];
const DAY_NAMES = ['일', '월', '화', '수', '목', '금', '토'];
let lastMealRows = [];

const DOM = {};

// 내부 프록시(/api/neis)를 통해 NEIS API 호출
const fetchNeis = async (ep, params = {}) => {
  const query = new URLSearchParams({ ep, ...params });
  const res = await fetch(`/api/neis?${query}`);
  if (!res.ok) throw new Error('API 네트워크 오류');
  return res.json();
};

const getLocalYMD = (addDays = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + addDays);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}${month}${day}`;
};

const formatDateWithDay = (ymd) => {
  const y = Number(ymd.slice(0, 4));
  const m = Number(ymd.slice(4, 6)) - 1;
  const d = Number(ymd.slice(6, 8));
  const dayName = DAY_NAMES[new Date(y, m, d).getDay()];
  return `${ymd.slice(4, 6)}.${ymd.slice(6, 8)} (${dayName})`;
};

const setUIState = ({ statusText = '', showStatus = false, showList = false, showResult = false }) => {
  DOM.status.textContent = statusText;
  DOM.status.classList.toggle('hidden', !showStatus);
  DOM.schoolList.classList.toggle('hidden', !showList);
  DOM.resultArea.classList.toggle('hidden', !showResult);
};

window.addEventListener('DOMContentLoaded', async () => {
  [
    'allergyBox', 'schoolInput', 'eduSelect', 'searchBtn', 'resetAllergyBtn',
    'status', 'schoolList', 'resultArea', 'schoolInfo', 'mealInfo', 'schedInfo'
  ].forEach((id) => {
    DOM[id] = document.getElementById(id);
  });

  DOM.searchBtn.addEventListener('click', searchSchool);
  DOM.schoolInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') searchSchool();
  });

  DOM.resetAllergyBtn.addEventListener('click', () => {
    DOM.allergyBox.querySelectorAll('input[type="checkbox"]').forEach((cb) => {
      cb.checked = false;
    });
    renderMeals();
  });

  DOM.allergyBox.innerHTML = ALLERGIES.map((item, idx) => `
    <label>
      <input type="checkbox" value="${idx + 1}"> ${item}
    </label>
  `).join('');

  // 체크박스 변경 이벤트를 컨테이너에서 일괄 처리
  DOM.allergyBox.addEventListener('change', (e) => {
    if (e.target.matches('input[type="checkbox"]')) renderMeals();
  });

  try {
    const sData = await fetchNeis('schoolInfo', { SCHUL_NM: '명인중학교', ATPT_OFCDC_SC_CODE: 'J10' });
    const defaultSchool = sData?.schoolInfo?.[1]?.row?.[0];
    if (defaultSchool) await getWeeklyData(defaultSchool);
  } catch (err) {
    console.error('기본 학교 조회 실패:', err);
  }
});

async function searchSchool() {
  const name = DOM.schoolInput.value.trim();
  if (!name) return alert('학교명을 입력해 주세요.');

  setUIState({ statusText: '학교를 검색하고 있습니다...', showStatus: true });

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

    const fragment = document.createDocumentFragment();
    schools.forEach((school) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'school-btn';
      btn.textContent = `${school.SCHUL_NM} (${school.ATPT_OFCDC_SC_NM}) - ${school.ORG_RDNMA}`;
      btn.addEventListener('click', () => {
        DOM.schoolList.classList.add('hidden');
        getWeeklyData(school);
      });
      fragment.appendChild(btn);
    });

    DOM.schoolList.innerHTML = '';
    DOM.schoolList.appendChild(fragment);
  } catch (err) {
    setUIState({ statusText: '학교 검색 중 오류가 발생했습니다.', showStatus: true });
  }
}

function renderMeals() {
  if (!lastMealRows.length) {
    DOM.mealInfo.innerHTML = '<div class="empty-msg">조회된 급식 데이터가 없습니다.</div>';
    return;
  }

  const todayYMD = getLocalYMD(0);
  // 선택된 알레르기 번호를 빠르게 조회하기 위해 Set 사용
  const checkedSet = new Set(
    Array.from(DOM.allergyBox.querySelectorAll('input:checked'), (el) => el.value)
  );

  DOM.mealInfo.innerHTML = lastMealRows.map((m) => {
    const isToday = m.MLSV_YMD === todayYMD;
    const filteredDishes = m.DDISH_NM
      .split('<br/>')
      .map((raw) => raw.trim())
      .filter(Boolean)
      .filter((dish) => {
        const match = dish.match(/\(([0-9.]+)\)/);
        if (!match) return true;
        const nums = match[1].split('.').filter(Boolean);
        return !nums.some((n) => checkedSet.has(n));
      });

    const dishItemsHtml = filteredDishes.length
      ? filteredDishes.map((dish) => {
          const match = dish.match(/\(([0-9.]+)\)/);
          const cleanName = dish.replace(/\(([0-9.]+)\)/g, '').trim();
          const allergyBadge = match ? `<span class="allergy-num">${match[1].replace(/\.$/, '')}</span>` : '';
          return `<li><span>${cleanName}</span>${allergyBadge}</li>`;
        }).join('')
      : '<li style="color:#8b95a1;">제외 후 표시할 메뉴가 없습니다.</li>';

    return `
      <div class="meal-card ${isToday ? 'today' : ''}">
        <div class="meal-date-badge">
          <span>${formatDateWithDay(m.MLSV_YMD)}</span>
          ${isToday ? '<span class="today-tag">오늘</span>' : ''}
        </div>
        <ul class="dish-list">${dishItemsHtml}</ul>
      </div>
    `;
  }).join('');
}

function renderSchoolInfo(school) {
  const homepage = school.HMPG_ADRES
    ? (school.HMPG_ADRES.startsWith('http') ? school.HMPG_ADRES : `http://${school.HMPG_ADRES}`)
    : '';

  DOM.schoolInfo.innerHTML = `
    <div class="info-row">
      <span class="info-label">학교명</span>
      <span class="info-value"><strong>${school.SCHUL_NM}</strong> (${school.SCHUL_KND_SC_NM} · ${school.FOND_SC_NM})</span>
    </div>
    <div class="info-row">
      <span class="info-label">주소</span>
      <span class="info-value">${school.ORG_RDNMA || '-'}</span>
    </div>
    <div class="info-row">
      <span class="info-label">전화번호</span>
      <span class="info-value">${school.ORG_TELNO || '-'}</span>
    </div>
    <div class="info-row">
      <span class="info-label">홈페이지</span>
      <span class="info-value">${homepage ? `<a href="${homepage}" target="_blank" rel="noopener noreferrer">${school.HMPG_ADRES}</a>` : '-'}</span>
    </div>
  `;
}

async function getWeeklyData(school) {
  setUIState({ statusText: '데이터를 불러오는 중입니다...', showStatus: true });

  const { ATPT_OFCDC_SC_CODE, SD_SCHUL_CODE } = school;
  const fromYMD = getLocalYMD(0);
  const toYMD = getLocalYMD(7);
  const monthToYMD = getLocalYMD(30);
  const baseParams = { ATPT_OFCDC_SC_CODE, SD_SCHUL_CODE };

  try {
    const [mData, schData] = await Promise.all([
      fetchNeis('mealServiceDietInfo', { ...baseParams, MLSV_FROM_YMD: fromYMD, MLSV_TO_YMD: toYMD }),
      fetchNeis('SchoolSchedule', { ...baseParams, AA_FROM_YMD: fromYMD, AA_TO_YMD: monthToYMD })
    ]);

    renderSchoolInfo(school);

    lastMealRows = mData?.mealServiceDietInfo?.[1]?.row || [];
    renderMeals();

    const schedRows = schData?.SchoolSchedule?.[1]?.row || [];
    const filteredScheds = schedRows.filter(
      (s) => !EXCLUDE_EVENTS.some((word) => s.EVENT_NM.includes(word))
    );

    DOM.schedInfo.innerHTML = filteredScheds.length
      ? filteredScheds.map((s) => `
          <div class="sched-item">
            <span class="sched-name">${s.EVENT_NM}</span>
            <span class="sched-date">${formatDateWithDay(s.AA_YMD)}</span>
          </div>
        `).join('')
      : '<div class="empty-msg">예정된 주요 학사일정이 없습니다.</div>';

    setUIState({ showResult: true });
  } catch (err) {
    setUIState({ statusText: '데이터를 불러오는 중 오류가 발생했습니다.', showStatus: true });
  }
}
