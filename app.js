(function () {
  const D = window.GUIDELINE_DATA;

  const STORAGE_KEYS = {
    level: 'seoul_ai_guideline_level_v1',
    checks: 'seoul_ai_guideline_checks_v1',
    customItems: 'seoul_ai_guideline_custom_items_v1'
  };

  const LEVEL_LABELS = {
    elementary: '초등학교',
    middle: '중학교',
    high: '고등학교'
  };

  const state = {
    route: 'home',
    level: localStorage.getItem(STORAGE_KEYS.level) || 'elementary',
    checks: safeParse(localStorage.getItem(STORAGE_KEYS.checks), {}),
    customItems: safeParse(localStorage.getItem(STORAGE_KEYS.customItems), {
      school: [],
      grade: [],
      teacher: []
    }),
    wizard: {
      privacy: false,
      curriculum: false,
      genAi: false
    },
    practiceTab: 'class',
    checklistTab: 'usage',
    adoptionUnitTab: 'school',
    safetyFilter: 'all',
    glossaryFilter: '전체',
    rolePrincipleTab: 'teacher'
  };

  function safeParse(str, fallback) {
    try {
      return str ? JSON.parse(str) : fallback;
    } catch {
      return fallback;
    }
  }

  function saveChecks() {
    localStorage.setItem(STORAGE_KEYS.checks, JSON.stringify(state.checks));
  }

  function saveCustomItems() {
    localStorage.setItem(STORAGE_KEYS.customItems, JSON.stringify(state.customItems));
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function valueBadgeHtml(valueStr) {
    const parts = String(valueStr).split('·').map(s => s.trim());
    const map = {
      '주도성': 'val-orange',
      '합목적성': 'val-green',
      '포용성': 'val-purple',
      '안전성': 'val-blue',
      '투명성': 'val-amber'
    };
    return parts.map(p => `<span class="val-badge ${map[p] || 'val-amber'}">${escapeHtml(p)}</span>`).join(' ');
  }

  let toastTimer = null;
  function showToast(msg) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.hidden = true;
    }, 2600);
  }

  async function copyText(text, label) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      showToast(`📋 ${label || '문구'}가 복사되었습니다!`);
    } catch {
      showToast('복사에 실패했습니다. 직접 드래그하여 복사해 주세요.');
    }
  }

  // Build Full-Text Search Index
  function buildSearchIndex() {
    const idx = [];

    D.glossary.forEach(g => {
      idx.push({
        route: 'glossary',
        tag: '핵심 용어',
        page: g.page,
        title: g.term,
        text: g.desc
      });
    });

    D.adoptionSteps.forEach(s => {
      const extra = [
        s.summary,
        ...(s.items ? s.items.map(i => `${i.unit}: ${i.text}`) : []),
        ...(s.conditions || []),
        ...(s.essentialCriteria ? s.essentialCriteria.map(c => `${c.name} ${c.checks.join(' ')}`) : []),
        ...(s.adminProcedures || []),
        s.note || '',
        s.optionalNote || '',
        s.tip || ''
      ].join(' ');
      idx.push({
        route: 'adoption',
        tag: `도입 절차 · ${s.step}`,
        page: s.page,
        title: s.title,
        text: extra
      });
    });

    D.riskMatrix.forEach(r => {
      idx.push({
        route: 'safety',
        tag: '위험 대응 매뉴얼',
        page: r.page,
        title: r.title,
        text: `${r.risks.join(' · ')} / 대응: ${r.actions.join(' · ')}`
      });
    });

    D.teacherWorkScenarios.forEach(sc => {
      idx.push({
        route: 'practice',
        practiceTab: sc.id,
        tag: '교사 실무 가이드',
        page: sc.page,
        title: sc.title,
        text: `${sc.doList.map(d => `${d.level} ${d.tag}: ${d.text}`).join(' ')} 주의: ${sc.dontList.join(' ')}`
      });
    });

    D.teacherCoreGuides.forEach(g => {
      idx.push({
        route: 'practice',
        tag: `교사 핵심 가이드 ${g.num}`,
        page: g.page,
        title: `${g.title} - ${g.headline}`,
        text: g.desc
      });
    });

    Object.entries(D.schoolLevelAdoption).forEach(([lvl, info]) => {
      idx.push({
        route: 'adoption',
        level: lvl,
        tag: `생성형 AI 도입 · ${info.label}`,
        page: info.page,
        title: `${info.label} 생성형 AI 도입 가이드`,
        text: `${info.summary} ${info.principles.join(' ')} ${info.considerations.map(c => `${c.title} ${c.desc}`).join(' ')} ${info.reflectionQuestions.map(q => q.text).join(' ')}`
      });
    });

    D.studentParentGuides.templates.forEach(t => {
      idx.push({
        route: 'templates',
        tag: `복사 안내문 · ${t.target}`,
        page: t.page,
        title: t.title,
        text: Object.values(t.contentByLevel).join(' ')
      });
    });

    D.legalReferences.forEach(l => {
      idx.push({
        route: 'glossary',
        tag: '관련 법령',
        page: 'p.81',
        title: l.name,
        text: l.note
      });
    });

    return idx;
  }

  const SEARCH_INDEX = buildSearchIndex();

  function highlightMatch(text, q) {
    const safe = escapeHtml(text);
    const terms = q.trim().split(/\s+/).filter(Boolean);
    if (!terms.length) return safe;
    const escaped = terms.map(t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    const re = new RegExp(`(${escaped.join('|')})`, 'gi');
    return safe.replace(re, '<mark>$1</mark>');
  }

  function renderSearchResults(query) {
    const panel = document.getElementById('searchResultsPanel');
    const clearBtn = document.getElementById('searchClearBtn');
    const q = query.trim();
    clearBtn.hidden = !q;

    if (!q) {
      panel.hidden = true;
      return;
    }

    const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
    const hits = SEARCH_INDEX.filter(item => {
      const hay = `${item.title} ${item.tag} ${item.text} ${item.page}`.toLowerCase();
      return terms.every(t => hay.includes(t));
    }).slice(0, 18);

    panel.hidden = false;
    if (!hits.length) {
      panel.innerHTML = `
        <div class="search-result-header">
          <strong>“${escapeHtml(q)}” 검색 결과 (0건)</strong>
          <button class="btn btn-sm btn-outline" id="closeSearchPanelBtn">닫기</button>
        </div>
        <p style="margin:0;color:var(--text-muted);font-size:14px;">일치하는 항목이 없습니다. ‘학운위’, ‘만 14세’, ‘생기부’, ‘할루시네이션’, ‘바이브 코딩’, ‘에듀집’ 등으로 검색해 보세요.</p>
      `;
    } else {
      panel.innerHTML = `
        <div class="search-result-header">
          <strong>“${escapeHtml(q)}” 검색 결과 (${hits.length}건)</strong>
          <button class="btn btn-sm btn-outline" id="closeSearchPanelBtn">닫기</button>
        </div>
        <div class="search-result-list">
          ${hits.map((h, i) => `
            <div class="search-result-item" data-hit-idx="${i}">
              <div class="search-result-top">
                <span class="step-badge">${escapeHtml(h.tag)}</span>
                <span class="page-badge">${escapeHtml(h.page)}</span>
                <span class="search-result-title">${highlightMatch(h.title, q)}</span>
              </div>
              <div class="search-result-snippet">${highlightMatch(h.text.slice(0, 150) + (h.text.length > 150 ? '…' : ''), q)}</div>
            </div>
          `).join('')}
        </div>
      `;

      panel.querySelectorAll('.search-result-item').forEach((el, idx) => {
        el.addEventListener('click', () => {
          const hit = hits[idx];
          if (hit.level) setLevel(hit.level, false);
          if (hit.practiceTab) state.practiceTab = hit.practiceTab;
          panel.hidden = true;
          navigate(hit.route);
        });
      });
    }

    const closeBtn = document.getElementById('closeSearchPanelBtn');
    if (closeBtn) {
      closeBtn.addEventListener('click', () => {
        panel.hidden = true;
      });
    }
  }

  // ==================== VIEWS ====================

  function renderHome() {
    const lvlInfo = D.schoolLevelAdoption[state.level];
    return `
      <section class="hero-banner">
        <span class="hero-eyebrow">${escapeHtml(D.meta.publisher)} · ${escapeHtml(D.meta.version)} (${escapeHtml(D.meta.publishDate)})</span>
        <h1>학교 현장에서 바로 쓰는 AI·에듀테크 업무 가이드</h1>
        <p>“${escapeHtml(D.meta.vision)}” — 84쪽 가이드라인의 핵심 절차, 학운위 심의 기준, 수업·평가 체크리스트, 안내문 문구를 한곳에서 빠르게 찾으세요.</p>
        <div class="hero-tags">
          <button class="tag-chip" data-quick-search="학운위">#학운위 심의</button>
          <button class="tag-chip" data-quick-search="만 14세">#만 14세 연령 제한</button>
          <button class="tag-chip" data-quick-search="생활기록부">#생기부·평가 주의</button>
          <button class="tag-chip" data-quick-search="에듀집">#에듀집(edzip.kr)</button>
          <button class="tag-chip" data-quick-search="할루시네이션">#할루시네이션 대응</button>
          <button class="tag-chip" data-quick-search="바이브 코딩">#바이브 코딩</button>
        </div>
      </section>

      <section class="alert-strip" aria-label="교사 필수 원칙 3가지">
        <div class="alert-mini danger">
          <strong>🚫 학생 개인정보 절대 입력 금지</strong>
          이름·학번·성적·생기부·상담 내용·사진 등은 외부 AI에 입력하지 않습니다. (p.72, p.74~75)
        </div>
        <div class="alert-mini info">
          <strong>⚖️ 학운위 심의 ≠ 개인정보 동의</strong>
          두 절차는 별개입니다. 심의 대상이 아니어도 개인정보 처리 시 사전 동의 필수! (p.29)
        </div>
        <div class="alert-mini amber">
          <strong>👩‍🏫 최종 판단과 책임은 교사에게</strong>
          학생 평가·진로·정서 분석은 고영향 AI 영역으로 반드시 교사가 최종 개입합니다. (p.9, p.72)
        </div>
      </section>

      <div class="page-header" style="margin-bottom:14px;">
        <div>
          <h2 style="margin:0;font-size:19px;font-weight:800;">업무 상황별 빠른 바로가기</h2>
          <p style="font-size:13.5px;">현재 선택된 학교급: <strong>${LEVEL_LABELS[state.level]}</strong> (좌측 또는 상단에서 변경 가능)</p>
        </div>
      </div>

      <section class="quick-grid">
        <a href="#adoption" class="quick-card">
          <div class="quick-card-icon">🧭</div>
          <h3>새 AI·에듀테크 도입 / 학운위</h3>
          <p>학운위 심의 대상 판별기, 개인정보 보호법 5대 필수 기준, 7일 전 공고 등 5단계 절차 확인</p>
          <span class="quick-cta">심의 판별기 열기 →</span>
        </a>
        <a href="#practice" class="quick-card">
          <div class="quick-card-icon">📚</div>
          <h3>수업 · 과제 · 평가 · 행정 실무</h3>
          <p>수업 설계, 수행평가 표절 예방, 생기부 작성, 행정 문서, 바이브 코딩의 실천/주의 기준</p>
          <span class="quick-cta">영역별 실무 보기 →</span>
        </a>
        <a href="#checklist" class="quick-card">
          <div class="quick-card-icon">✅</div>
          <h3>자가점검 체크리스트 (저장·인쇄)</h3>
          <p>${LEVEL_LABELS[state.level]} 교사용 활용 전·중·후 점검표, 학교·학년·교사 도입 점검표(커스텀 항목 추가)</p>
          <span class="quick-cta">체크리스트 점검 →</span>
        </a>
        <a href="#templates" class="quick-card">
          <div class="quick-card-icon">📋</div>
          <h3>학생·학부모 안내문 원클릭 복사</h3>
          <p>칠판용 안전 수칙, 수행평가 허용 범위 공지, 가정통신문(e-알리미), 학운위 기안 문구</p>
          <span class="quick-cta">문구 바로 복사 →</span>
        </a>
        <a href="#safety" class="quick-card">
          <div class="quick-card-icon">🛡️</div>
          <h3>위험 상황 대응 · 범용 vs 교육용</h3>
          <p>유해 콘텐츠 노출 시 즉각 대응(중단→보고→기록→후속지도) 등 7대 위험 매뉴얼과 AI 비교</p>
          <span class="quick-cta">대응 매뉴얼 보기 →</span>
        </a>
        <a href="#glossary" class="quick-card">
          <div class="quick-card-icon">📖</div>
          <h3>12대 용어 · 5대 가치 · 법령</h3>
          <p>AI·에듀테크·학습지원 SW 관계도, 고영향 AI, UDL, 5대 핵심 가치 및 관련 법령 7종</p>
          <span class="quick-cta">용어·법령 사전 →</span>
        </a>
      </section>

      <section class="card">
        <h3 class="card-title">🏫 ${LEVEL_LABELS[state.level]} 핵심 요약 한눈에 보기 <span class="page-badge">${lvlInfo.page}</span></h3>
        <p style="margin:0 0 12px;font-size:14.5px;color:var(--text-secondary);">${escapeHtml(lvlInfo.summary)}</p>
        <div class="stage-row">
          ${lvlInfo.stages.map(st => `
            <div class="stage-box">
              <strong>${escapeHtml(st.step)}</strong>
              <p>${escapeHtml(st.desc)}</p>
            </div>
          `).join('')}
        </div>
        <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:12px;">
          <a href="#adoption" class="btn btn-primary btn-sm">${LEVEL_LABELS[state.level]} 도입 가이드 자세히 →</a>
          <a href="#checklist" class="btn btn-outline btn-sm">${LEVEL_LABELS[state.level]} 교사 체크리스트 →</a>
        </div>
      </section>
    `;
  }

  function renderAdoption() {
    const lvlInfo = D.schoolLevelAdoption[state.level];
    const isReviewNeeded = state.wizard.privacy || state.wizard.curriculum;

    const ageAlert = {
      elementary: '⚠️ 초등학생은 대부분의 범용 AI(만 13~14세 제한) 직접 사용이 원칙적으로 제한됩니다. 보안·유해정보 차단이 검증된 교육용 AI를 우선 도입하세요. (p.32)',
      middle: '⚠️ 중학교는 만 14세 미만(중1)과 미만·이상 혼재(중2) 시기입니다. 학급 연령을 확인하고 범용 AI 이용 약관 및 법정대리인 동의 절차를 반드시 확인하세요. (p.33)',
      high: 'ℹ️ 고등학교에서 범용 AI를 도입할 경우, 개별 서비스 약관의 연령 제한과 입력 데이터 학습 활용(수집·처리) 방침을 사전에 반드시 확인하세요. (p.34)'
    }[state.level];

    return `
      <div class="page-header">
        <div>
          <h1>도입 · 학교운영위원회 심의 절차</h1>
          <p>새로운 AI·에듀테크 도입 전 타당성 점검부터 학운위 심의·개인정보 사전 동의까지 한 번에 확인합니다. <span class="page-badge">p.22~36</span></p>
        </div>
      </div>

      <!-- Interactive 학운위 심의 판별기 -->
      <section class="card wizard-card">
        <h2 class="card-title">⚡ 학습지원 소프트웨어 학운위 심의 판별기 <span class="page-badge">p.28~29</span></h2>
        <p style="margin:0;font-size:14px;color:var(--text-secondary);">도입하려는 AI·에듀테크 도구에 해당하는 항목을 모두 체크해 보세요.</p>
        <div class="wizard-options">
          <label class="wizard-check">
            <input type="checkbox" id="wizPrivacy" ${state.wizard.privacy ? 'checked' : ''} />
            <div>
              <strong>① 학생들의 개인정보를 수집·이용·제공 등 처리한다</strong>
              <div style="font-size:13px;color:var(--text-muted);">회원가입(이메일/이름), 학번 입력, 학습 기록·음성·얼굴 등 식별 정보 처리 포함</div>
            </div>
          </label>
          <label class="wizard-check">
            <input type="checkbox" id="wizCurriculum" ${state.wizard.curriculum ? 'checked' : ''} />
            <div>
              <strong>② 교육과정상 교과 성취기준과 관련된 학습콘텐츠를 포함하며, 교육과정 운영 지원을 목적으로 개발·보급되었다</strong>
              <div style="font-size:13px;color:var(--text-muted);">교과 연계 AI 튜터, 문제은행, 학습지원 플랫폼 등</div>
            </div>
          </label>
          <label class="wizard-check">
            <input type="checkbox" id="wizGenAi" ${state.wizard.genAi ? 'checked' : ''} />
            <div>
              <strong>③ 텍스트·이미지·코드 등을 생성하는 ‘생성형 AI’ 기능이 포함되어 있다</strong>
              <div style="font-size:13px;color:var(--text-muted);">범용 AI(ChatGPT, Gemini, Claude 등) 또는 교육용 생성형 AI</div>
            </div>
          </label>
        </div>

        <div class="wizard-result ${isReviewNeeded ? 'needed' : 'not-needed'}">
          <h4>${isReviewNeeded ? '📌 판별 결과: 학교운영위원회 심의 대상 (학습지원 소프트웨어 해당)' : '✅ 판별 결과: 학운위 심의 대상 아님 (바로 4단계 도입 확정 가능)'}</h4>
          <ul>
            ${isReviewNeeded ? `
              <li><strong>필수 조치 1 (기준 확인):</strong> 학운위 상정 전 <strong>에듀집(<a href="https://edzip.kr" target="_blank" rel="noopener" style="text-decoration:underline;">edzip.kr</a>)</strong>에서 공급자 등록 <strong>개인정보 보호법 5대 필수 기준</strong> 및 증빙 자료를 확인하세요. (개인정보 미처리 + ②만 해당 시 선택 기준 활용 가능)</li>
              <li><strong>필수 조치 2 (학운위 심의):</strong> 선정 심의안 기안 → <strong>회의 개최 7일 전</strong> 위원 안건 송부 → <strong>학교 홈페이지</strong> 일정·안건 공고 → 필요 시 교과협의회 대표 설명 → 학교장 이송</li>
            ` : `
              <li>두 가지 법적 조건에 모두 해당하지 않으므로 학운위 심의 단계 없이 학교 내부 검토 후 바로 도입을 확정할 수 있습니다. (단, 서울시교육청 권장 <strong>도입 타당성 사전 진단</strong>을 권장합니다.)</li>
            `}
            ${state.wizard.privacy ? `
              <li><strong>필수 조치 3 (개인정보 사전 동의):</strong> 심의 통과와 <strong>별개로</strong> 실제 활용 전 보호자(만 14세 미만 필수) 또는 학생 본인의 <strong>개인정보 수집·이용·제3자 제공 사전 동의서</strong>를 반드시 받아야 합니다.</li>
            ` : `
              <li><strong>개인정보 유의:</strong> 만약 수업 중 학생이 계정을 만들거나 이름·사진 등을 조금이라도 입력하게 된다면 반드시 사전 동의 절차를 거쳐야 합니다.</li>
            `}
            ${state.wizard.genAi ? `<li><strong>생성형 AI 추가 확인 (${LEVEL_LABELS[state.level]}):</strong> ${ageAlert}</li>` : ''}
          </ul>
        </div>
      </section>

      <!-- 5단계 도입 절차 -->
      <h2 style="font-size:19px;font-weight:800;margin:0 0 12px;">단계별 공식 도입 절차 (사전 단계 ~ 4단계)</h2>
      <div class="timeline">
        ${D.adoptionSteps.map(s => `
          <article class="step-card">
            <div class="step-head">
              <span class="step-num">${escapeHtml(s.step)}</span>
              <span class="step-badge">${escapeHtml(s.badge)}</span>
              <h3 style="margin:0;font-size:16.5px;font-weight:800;">${escapeHtml(s.title)}</h3>
              <span class="page-badge">${escapeHtml(s.page)}</span>
            </div>
            <p style="margin:0 0 10px;font-size:14px;color:var(--text-secondary);">${escapeHtml(s.summary)}</p>

            ${s.items ? `
              <div class="criteria-grid">
                ${s.items.map(it => `
                  <div class="criteria-box">
                    <strong>${escapeHtml(it.unit)} 단위</strong>
                    <div>${escapeHtml(it.text)}</div>
                  </div>
                `).join('')}
              </div>
            ` : ''}

            ${s.conditions ? `
              <div class="callout">
                ${s.conditions.map(c => `<div style="font-weight:700;">${escapeHtml(c)}</div>`).join('')}
                <div style="margin-top:6px;font-size:13.5px;">${escapeHtml(s.note)}</div>
              </div>
            ` : ''}

            ${s.essentialCriteria ? `
              <div class="criteria-grid">
                ${s.essentialCriteria.map(c => `
                  <div class="criteria-box">
                    <strong>${escapeHtml(c.num)} ${escapeHtml(c.name)}</strong>
                    <ul>${c.checks.map(ch => `<li>${escapeHtml(ch)}</li>`).join('')}</ul>
                  </div>
                `).join('')}
              </div>
              <p style="margin:10px 0 0;font-size:13px;color:var(--text-muted);">※ ${escapeHtml(s.optionalNote)}</p>
            ` : ''}

            ${s.adminProcedures ? `
              <ul style="margin:6px 0 0;padding-left:20px;font-size:14px;">
                ${s.adminProcedures.map(p => `<li>${escapeHtml(p)}</li>`).join('')}
              </ul>
            ` : ''}

            ${s.tip ? `
              <div class="callout danger">
                <strong>💡 Tip! 꼭 확인하세요!</strong><br />
                ${escapeHtml(s.tip)}
              </div>
            ` : ''}
          </article>
        `).join('')}
      </div>

      <!-- 학교급별 생성형 AI 도입 가이드 -->
      <section class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:12px;">
          <h2 class="card-title" style="margin:0;">🏫 ${LEVEL_LABELS[state.level]} 생성형 AI 도입 가이드 <span class="page-badge">${lvlInfo.page}</span></h2>
          <div class="level-switcher" style="width:210px;">
            <button class="level-btn ${state.level === 'elementary' ? 'active' : ''}" data-level="elementary">초등</button>
            <button class="level-btn ${state.level === 'middle' ? 'active' : ''}" data-level="middle">중등</button>
            <button class="level-btn ${state.level === 'high' ? 'active' : ''}" data-level="high">고등</button>
          </div>
        </div>
        <div class="callout">${escapeHtml(lvlInfo.summary)}</div>

        <div class="grid-2" style="margin-bottom:16px;">
          <div class="criteria-box">
            <strong>발달 특성</strong>
            <ul style="display:grid;gap:6px;margin-top:6px;">
              ${lvlInfo.traits.map(t => `<li><strong>${escapeHtml(t.title)}:</strong> ${escapeHtml(t.desc)}</li>`).join('')}
            </ul>
          </div>
          <div class="criteria-box">
            <strong>도입 원칙 및 방향</strong>
            <ul style="display:grid;gap:6px;margin-top:6px;">
              ${lvlInfo.principles.map(p => `<li>${escapeHtml(p)}</li>`).join('')}
            </ul>
          </div>
        </div>

        <strong style="display:block;margin-bottom:6px;font-size:14.5px;">단계적 활용 방향 (점진적 확장)</strong>
        <div class="stage-row">
          ${lvlInfo.stages.map(st => `
            <div class="stage-box">
              <strong>${escapeHtml(st.step)}</strong>
              <p>${escapeHtml(st.desc)}</p>
            </div>
          `).join('')}
        </div>

        <strong style="display:block;margin:16px 0 8px;font-size:14.5px;">도입 시 이것만은 꼭 고려해요</strong>
        <div class="grid-2">
          ${lvlInfo.considerations.map(c => `
            <div class="criteria-box">
              <strong>${escapeHtml(c.title)}</strong>
              <div>${escapeHtml(c.desc)}</div>
            </div>
          `).join('')}
        </div>
      </section>
    `;
  }

  function renderPractice() {
    const activeSc = D.teacherWorkScenarios.find(s => s.id === state.practiceTab) || D.teacherWorkScenarios[0];
    const currentLevelKorean = LEVEL_LABELS[state.level];

    return `
      <div class="page-header">
        <div>
          <h1>교사 수업 · 평가 · 행정 실무 가이드</h1>
          <p>생성형 AI를 교실과 교무실에서 안전하고 전문적으로 활용하기 위한 영역별 실천·주의 기준입니다. <span class="page-badge">p.72~75</span></p>
        </div>
      </div>

      <div class="tabs" role="tablist">
        ${D.teacherWorkScenarios.map(sc => `
          <button class="tab-btn ${sc.id === activeSc.id ? 'active' : ''}" data-practice-tab="${sc.id}">
            ${escapeHtml(sc.title.split(' (')[0])}
          </button>
        `).join('')}
      </div>

      <section class="card" style="margin-bottom:22px;">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:14px;">
          <h2 class="card-title" style="margin:0;">${escapeHtml(activeSc.title)} <span class="page-badge">${escapeHtml(activeSc.page)}</span></h2>
          <span style="font-size:12.5px;color:var(--text-muted);">주황 테두리 = 현재 선택 학교급(<strong>${currentLevelKorean}</strong>)</span>
        </div>

        <div class="do-dont-grid">
          <div class="do-box">
            <h3>✅ 실천해요</h3>
            ${activeSc.doList.map(d => {
              const isMatch = d.level === currentLevelKorean;
              return `
                <div class="do-item ${isMatch ? 'highlighted' : ''}">
                  <div style="display:flex;align-items:center;gap:6px;margin-bottom:5px;flex-wrap:wrap;">
                    <span class="step-badge">${escapeHtml(d.level)}</span>
                    <strong>${escapeHtml(d.tag)}</strong>
                  </div>
                  <div>${escapeHtml(d.text)}</div>
                </div>
              `;
            }).join('')}
          </div>

          <div class="dont-box">
            <h3>⚠️ 주의해요 (필수 준수)</h3>
            <ul>
              ${activeSc.dontList.map(item => `<li>${escapeHtml(item)}</li>`).join('')}
            </ul>
          </div>
        </div>
      </section>

      <section class="card">
        <h2 class="card-title">🧭 교사가 기억할 생성형 AI 7대 핵심 가이드 <span class="page-badge">p.72</span></h2>
        <div class="grid-2" style="margin-top:12px;">
          ${D.teacherCoreGuides.map(g => `
            <div class="criteria-box">
              <div style="display:flex;align-items:center;gap:7px;margin-bottom:6px;flex-wrap:wrap;">
                <span class="step-num" style="padding:2px 8px;font-size:11.5px;">가이드 ${g.num}</span>
                <strong>${escapeHtml(g.title)}</strong>
                ${valueBadgeHtml(g.value)}
              </div>
              <div style="font-weight:700;color:var(--text);margin-bottom:4px;">${escapeHtml(g.headline)}</div>
              <div style="color:var(--text-secondary);">${escapeHtml(g.desc)}</div>
            </div>
          `).join('')}
        </div>
      </section>
    `;
  }

  function getActiveChecklistItems() {
    if (state.checklistTab === 'usage') {
      const data = D.checklists.teacherUsage[state.level];
      return [...data.before, ...data.during, ...data.after];
    }
    if (state.checklistTab === 'adoption') {
      const u = D.checklists.adoptionUnits[state.adoptionUnitTab];
      const customs = state.customItems[state.adoptionUnitTab] || [];
      return [...u.items, ...customs];
    }
    const r = D.schoolLevelAdoption[state.level].reflectionQuestions;
    return r.map((item, idx) => ({ id: `refl-${state.level}-${idx}`, text: item.text }));
  }

  function renderChecklist() {
    const activeItems = getActiveChecklistItems();
    const total = activeItems.length;
    const done = activeItems.filter(it => state.checks[it.id]).length;
    const pct = total ? Math.round((done / total) * 100) : 0;

    let bodyHtml = '';

    if (state.checklistTab === 'usage') {
      const data = D.checklists.teacherUsage[state.level];
      const groups = [
        { key: 'before', title: '1. 활용 전 — 생각하고 준비하기', items: data.before },
        { key: 'during', title: '2. 활용 중 — 관찰하고 지도하기', items: data.during },
        { key: 'after', title: '3. 활용 후 — 평가하고 기록하기', items: data.after }
      ];
      bodyHtml = `
        <div class="callout" style="margin-top:0;">
          <strong>${LEVEL_LABELS[state.level]} 교사용 활용 체크리스트</strong> <span class="page-badge">${data.page}</span> — 체크한 내용은 이 기기 브라우저에 자동 저장되며, 상단 <strong>인쇄</strong> 버튼으로 A4 출력할 수 있습니다.
        </div>
        ${groups.map(g => `
          <div class="checklist-group">
            <div class="checklist-group-header">
              <h3>${escapeHtml(g.title)}</h3>
              <span class="page-badge">${g.items.filter(i => state.checks[i.id]).length} / ${g.items.length}</span>
            </div>
            <div class="check-list">
              ${g.items.map(item => `
                <label class="check-row ${state.checks[item.id] ? 'checked' : ''}">
                  <input type="checkbox" data-check-id="${item.id}" ${state.checks[item.id] ? 'checked' : ''} />
                  <div>
                    <div class="check-meta">${valueBadgeHtml(item.value)}</div>
                    <div class="check-text">${escapeHtml(item.text)}</div>
                  </div>
                </label>
              `).join('')}
            </div>
          </div>
        `).join('')}
      `;
    } else if (state.checklistTab === 'adoption') {
      const u = D.checklists.adoptionUnits[state.adoptionUnitTab];
      const customs = state.customItems[state.adoptionUnitTab] || [];
      bodyHtml = `
        <div class="tabs" style="border-bottom:none;padding-bottom:0;margin-bottom:14px;">
          <button class="tab-btn ${state.adoptionUnitTab === 'school' ? 'active' : ''}" data-unit-tab="school">🏫 학교 단위 (p.23)</button>
          <button class="tab-btn ${state.adoptionUnitTab === 'grade' ? 'active' : ''}" data-unit-tab="grade">👥 학년·교과 단위 (p.24)</button>
          <button class="tab-btn ${state.adoptionUnitTab === 'teacher' ? 'active' : ''}" data-unit-tab="teacher">👩‍🏫 교사 개인 단위 (p.25)</button>
        </div>
        <div class="callout" style="margin-top:0;">
          <strong>${escapeHtml(u.title)}: ${escapeHtml(u.question)}</strong> <span class="page-badge">${u.page}</span>
        </div>
        <div class="check-list">
          ${u.items.map(item => `
            <label class="check-row ${state.checks[item.id] ? 'checked' : ''}">
              <input type="checkbox" data-check-id="${item.id}" ${state.checks[item.id] ? 'checked' : ''} />
              <div>
                <div class="check-meta">
                  <span class="page-badge">${escapeHtml(item.area)}</span>
                  ${valueBadgeHtml(item.value)}
                </div>
                <div class="check-text">${escapeHtml(item.text)}</div>
              </div>
            </label>
          `).join('')}
          ${customs.map(item => `
            <label class="check-row ${state.checks[item.id] ? 'checked' : ''}">
              <input type="checkbox" data-check-id="${item.id}" ${state.checks[item.id] ? 'checked' : ''} />
              <div style="flex:1;">
                <div class="check-meta"><span class="step-badge">우리 학교/교실 추가 고민</span></div>
                <div class="check-text">${escapeHtml(item.text)}</div>
              </div>
              <button type="button" class="icon-btn print-hide" style="width:28px;height:28px;font-size:12px;" data-del-custom="${item.id}" title="삭제">✕</button>
            </label>
          `).join('')}
        </div>
        <form class="custom-item-form print-hide" id="customItemForm">
          <input type="text" id="customItemInput" placeholder="우리 학교·교실만의 도입 고민을 직접 추가해 보세요 (PDF 빈칸 활용)" required />
          <button type="submit" class="btn btn-primary btn-sm">+ 항목 추가</button>
        </form>
      `;
    } else {
      const info = D.schoolLevelAdoption[state.level];
      bodyHtml = `
        <div class="callout" style="margin-top:0;">
          <strong>${LEVEL_LABELS[state.level]} 생성형 AI 도입을 위한 성찰 질문</strong> <span class="page-badge">${info.page}</span><br />
          ${escapeHtml(info.summary)}
        </div>
        <div class="check-list">
          ${info.reflectionQuestions.map((item, idx) => {
            const id = `refl-${state.level}-${idx}`;
            return `
              <label class="check-row ${state.checks[id] ? 'checked' : ''}">
                <input type="checkbox" data-check-id="${id}" ${state.checks[id] ? 'checked' : ''} />
                <div>
                  <div class="check-meta"><span class="step-num" style="padding:2px 9px;font-size:11.5px;">${escapeHtml(item.q)}</span></div>
                  <div class="check-text">${escapeHtml(item.text)}</div>
                </div>
              </label>
            `;
          }).join('')}
        </div>
      `;
    }

    return `
      <div class="page-header">
        <div>
          <h1>자가점검 체크리스트</h1>
          <p>도입 전 사전 점검부터 수업 전·중·후 점검까지 클릭해서 기록하고 바로 인쇄할 수 있습니다.</p>
        </div>
      </div>

      <div class="tabs">
        <button class="tab-btn ${state.checklistTab === 'usage' ? 'active' : ''}" data-cl-tab="usage">수업 활용 전·중·후 (${LEVEL_LABELS[state.level]})</button>
        <button class="tab-btn ${state.checklistTab === 'adoption' ? 'active' : ''}" data-cl-tab="adoption">도입 전 단위별 점검 (학교·학년·교사)</button>
        <button class="tab-btn ${state.checklistTab === 'reflection' ? 'active' : ''}" data-cl-tab="reflection">생성형 AI 도입 성찰 질문 (${LEVEL_LABELS[state.level]})</button>
      </div>

      <div class="progress-bar-wrap">
        <div style="font-weight:800;font-size:14.5px;">점검 완료: <span style="color:var(--primary-hover);">${done} / ${total}</span> (${pct}%)</div>
        <div class="progress-track"><div class="progress-fill" style="width:${pct}%;"></div></div>
        <div style="display:flex;gap:8px;" class="print-hide">
          <button class="btn btn-outline btn-sm" id="resetChecklistBtn">현재 목록 초기화</button>
          <button class="btn btn-primary btn-sm" id="printChecklistBtn">🖨️ 인쇄 / PDF</button>
        </div>
      </div>

      ${bodyHtml}
    `;
  }

  function renderTemplates() {
    const parentGuide = D.studentParentGuides.parentGuides[state.level];
    const studentSixText = `[${LEVEL_LABELS[state.level]} 학생 생성형 AI 6대 핵심 가이드]\n` +
      D.studentParentGuides.studentSixGuides.map(g => `${g.num}. ${g.key}: ${g[state.level]}`).join('\n');

    return `
      <div class="page-header">
        <div>
          <h1>안내문 · 현장 문구 원클릭 복사</h1>
          <p><strong>${LEVEL_LABELS[state.level]}</strong> 기준 수업 안내, 수행평가 공지, 가정통신문(e-알리미), 학운위 기안 문구를 바로 복사해 활용하세요.</p>
        </div>
      </div>

      ${D.studentParentGuides.templates.map(t => {
        const text = t.contentByLevel[state.level];
        return `
          <article class="template-card">
            <div class="template-head">
              <div>
                <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:4px;">
                  <span class="step-badge">${escapeHtml(t.target)}</span>
                  <span class="page-badge">${escapeHtml(t.page)}</span>
                </div>
                <h3 style="margin:0;font-size:16.5px;font-weight:800;">${escapeHtml(t.title)} (${LEVEL_LABELS[state.level]})</h3>
              </div>
              <button class="btn btn-primary btn-sm" data-copy-tpl="${t.id}">📋 문구 복사</button>
            </div>
            <pre class="template-pre">${escapeHtml(text)}</pre>
          </article>
        `;
      }).join('')}

      <div class="grid-2">
        <section class="card">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;flex-wrap:wrap;">
            <h3 class="card-title" style="margin:0;">🎒 학생 6대 핵심 가이드 (${LEVEL_LABELS[state.level]}) <span class="page-badge">p.62</span></h3>
            <button class="btn btn-soft btn-sm" id="copyStudentSixBtn">📋 복사</button>
          </div>
          <ol style="margin:0;padding-left:20px;display:grid;gap:8px;font-size:14px;">
            ${D.studentParentGuides.studentSixGuides.map(g => `
              <li><strong>${escapeHtml(g.key)}:</strong> ${escapeHtml(g[state.level])}</li>
            `).join('')}
          </ol>
        </section>

        <section class="card">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;flex-wrap:wrap;">
            <h3 class="card-title" style="margin:0;">👨‍👩‍👧 학부모 가정 지도 수칙 (${LEVEL_LABELS[state.level]}) <span class="page-badge">${parentGuide.page}</span></h3>
            <button class="btn btn-soft btn-sm" id="copyParentGuideBtn">📋 복사</button>
          </div>
          <div class="callout" style="margin:0 0 10px;font-weight:700;">“${escapeHtml(parentGuide.slogan)}”</div>
          <ol style="margin:0;padding-left:20px;display:grid;gap:7px;font-size:13.8px;">
            ${parentGuide.points.map(p => `<li>${escapeHtml(p)}</li>`).join('')}
          </ol>
        </section>
      </div>
    `;
  }

  function renderSafety() {
    const sevLabel = { critical: '긴급 주의', high: '높음', medium: '상시 관리' };
    const filtered = state.safetyFilter === 'all'
      ? D.riskMatrix
      : D.riskMatrix.filter(r => r.severity === state.safetyFilter);

    return `
      <div class="page-header">
        <div>
          <h1>위험 상황 대응 매뉴얼 · 범용 vs 교육용 AI</h1>
          <p>생성형 AI 활용 중 발생할 수 있는 7대 위험 요소별 즉각 대응 방안과 도구 유형 비교표입니다. <span class="page-badge">p.30~31</span></p>
        </div>
      </div>

      <div class="callout danger" style="margin-top:0;margin-bottom:18px;">
        <strong>🚨 부적절·유해 콘텐츠 노출 시 즉각 대응 절차 (p.31)</strong><br />
        학생 화면에서 폭력·선정성·혐오·자해 유도 등 유해 콘텐츠 발견 시 → <strong>① 즉시 사용 중단 → ② 교사·관리자 보고 → ③ 상황 기록 → ④ 상담 및 후속 지도</strong>
      </div>

      <div class="tabs">
        <button class="tab-btn ${state.safetyFilter === 'all' ? 'active' : ''}" data-safety-filter="all">전체 7대 위험</button>
        <button class="tab-btn ${state.safetyFilter === 'critical' ? 'active' : ''}" data-safety-filter="critical">🚨 긴급 주의 (유해·개인정보)</button>
        <button class="tab-btn ${state.safetyFilter === 'high' ? 'active' : ''}" data-safety-filter="high">⚠️ 높음 (환각·정서 의존)</button>
        <button class="tab-btn ${state.safetyFilter === 'medium' ? 'active' : ''}" data-safety-filter="medium">📌 상시 관리 (과의존·저작권·편향)</button>
      </div>

      <div class="grid-2" style="margin-bottom:26px;">
        ${filtered.map(r => `
          <article class="card">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;flex-wrap:wrap;">
              <h3 style="margin:0;font-size:16px;font-weight:800;">${escapeHtml(r.title)}</h3>
              <span class="val-badge sev-${r.severity}">${sevLabel[r.severity]}</span>
            </div>
            <div style="margin-bottom:10px;">
              <div style="font-size:12.5px;font-weight:800;color:var(--danger-fg);margin-bottom:4px;">위험 요소</div>
              <ul style="margin:0;padding-left:18px;font-size:13.8px;color:var(--text-secondary);">
                ${r.risks.map(x => `<li>${escapeHtml(x)}</li>`).join('')}
              </ul>
            </div>
            <div style="background:var(--success-bg);border-radius:10px;padding:11px 13px;">
              <div style="font-size:12.5px;font-weight:800;color:var(--success-fg);margin-bottom:4px;">✅ 현장 대응 방안</div>
              <ul style="margin:0;padding-left:18px;font-size:13.8px;color:var(--text);">
                ${r.actions.map(x => `<li>${escapeHtml(x)}</li>`).join('')}
              </ul>
            </div>
          </article>
        `).join('')}
      </div>

      <section class="card">
        <h2 class="card-title">⚖️ 범용 AI vs 교육용 AI 실무 비교표 <span class="page-badge">p.30</span></h2>
        <p style="margin:0 0 12px;font-size:14px;color:var(--text-secondary);">특히 학생이 AI를 직접 다루는 수업 환경에서는 <strong>연령이 낮을수록 교육용 AI를 우선 도입</strong>하는 것을 원칙으로 합니다.</p>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th style="width:18%;">구분</th>
                <th style="width:41%;">범용 AI</th>
                <th style="width:41%;">교육용 AI (권장)</th>
              </tr>
            </thead>
            <tbody>
              ${D.aiComparison.map(row => `
                <tr>
                  <td><strong>${escapeHtml(row.item)}</strong></td>
                  <td>${escapeHtml(row.general)}</td>
                  <td style="background:#FFFDF7;">${escapeHtml(row.edu)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </section>
    `;
  }

  function renderGlossary() {
    const categories = ['전체', ...new Set(D.glossary.map(g => g.category))];
    const terms = state.glossaryFilter === '전체'
      ? D.glossary
      : D.glossary.filter(g => g.category === state.glossaryFilter);
    const roleData = D.principlesByRole[state.rolePrincipleTab];

    return `
      <div class="page-header">
        <div>
          <h1>핵심 용어 · 5대 가치 · 관련 법령</h1>
          <p>기안 작성, 교내 연수, 학부모 안내 시 정확한 용어와 법적 근거를 확인할 수 있습니다. <span class="page-badge">p.8~18, p.81</span></p>
        </div>
      </div>

      <!-- AI / 에듀테크 / 학습지원 소프트웨어 관계도 (p.8) -->
      <section class="diagram-box">
        <h2 class="card-title">🗺️ AI · 에듀테크 · 학습지원 소프트웨어 관계도 <span class="page-badge">p.8</span></h2>
        <p style="margin:0 0 14px;font-size:13.8px;color:var(--text-secondary);">AI와 에듀테크의 교집합이 <strong>교육용 AI</strong>이며, <strong>생성형 AI</strong>는 범용 AI와 교육용 AI 영역 모두에 걸칩니다. <strong>학습지원 소프트웨어</strong>는 법령(초·중등교육법 제29조의2)에서 별도로 정의한 개념입니다.</p>
        <svg class="diagram-svg" viewBox="0 0 680 310" role="img" aria-label="AI와 에듀테크, 학습지원 소프트웨어, 범용 AI, 교육용 AI, 생성형 AI의 포함 관계 다이어그램">
          <!-- AI outer box -->
          <rect x="18" y="16" width="380" height="276" rx="28" fill="#F8FAFC" stroke="#94A3B8" stroke-width="2" />
          <text x="42" y="48" font-size="18" font-weight="800" fill="#475569">AI (인공지능)</text>

          <!-- Edutech outer box -->
          <rect x="242" y="34" width="420" height="258" rx="28" fill="#FEF3C7" fill-opacity="0.32" stroke="#D97706" stroke-width="2" />
          <text x="546" y="64" font-size="18" font-weight="800" fill="#B45309">에듀테크</text>

          <!-- 학습지원 소프트웨어 box -->
          <rect x="266" y="76" width="290" height="196" rx="22" fill="#FFFFFF" fill-opacity="0.72" stroke="#64748B" stroke-width="1.8" stroke-dasharray="6 4" />
          <text x="356" y="102" font-size="14" font-weight="800" fill="#334155">학습지원 소프트웨어 (법적 개념)</text>

          <!-- 범용 AI circle -->
          <circle cx="136" cy="170" r="64" fill="#A7F3D0" fill-opacity="0.7" stroke="#059669" stroke-width="2" />
          <text x="136" y="166" text-anchor="middle" font-size="15" font-weight="800" fill="#065F46">범용 AI</text>
          <text x="136" y="186" text-anchor="middle" font-size="11.5" fill="#047857">ChatGPT·Gemini 등</text>

          <!-- 교육용 AI circle -->
          <circle cx="332" cy="170" r="56" fill="#BFDBFE" fill-opacity="0.78" stroke="#2563EB" stroke-width="2" />
          <text x="332" y="166" text-anchor="middle" font-size="15" font-weight="800" fill="#1E3A8A">교육용 AI</text>
          <text x="332" y="185" text-anchor="middle" font-size="11" fill="#1D4ED8">교집합 · 안전장치</text>

          <!-- 생성형 AI circle overlapping both -->
          <circle cx="236" cy="224" r="54" fill="#FDBA74" fill-opacity="0.78" stroke="#EA580C" stroke-width="2" />
          <text x="236" y="220" text-anchor="middle" font-size="14.5" font-weight="800" fill="#9A3412">생성형 AI</text>
          <text x="236" y="238" text-anchor="middle" font-size="11" fill="#9A3412">범용·교육용 모두 존재</text>

          <!-- Non-AI Edutech label -->
          <text x="608" y="182" text-anchor="middle" font-size="12.5" font-weight="700" fill="#92400E">비AI 에듀테크</text>
          <text x="608" y="200" text-anchor="middle" font-size="11" fill="#B45309">LMS·퀴즈·협업도구</text>
        </svg>
      </section>

      <!-- 12대 핵심 용어 -->
      <section style="margin-bottom:26px;">
        <h2 style="font-size:19px;font-weight:800;margin:0 0 12px;">12대 핵심 용어 사전</h2>
        <div class="tabs">
          ${categories.map(cat => `
            <button class="tab-btn ${state.glossaryFilter === cat ? 'active' : ''}" data-glossary-filter="${escapeHtml(cat)}">${escapeHtml(cat)}</button>
          `).join('')}
        </div>
        <div class="grid-2">
          ${terms.map(g => `
            <article class="card">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;flex-wrap:wrap;">
                <span class="step-badge">${g.num}. ${escapeHtml(g.category)}</span>
                <span class="page-badge">${escapeHtml(g.page)}</span>
              </div>
              <h3 style="margin:0 0 6px;font-size:15.5px;font-weight:800;">${escapeHtml(g.term)}</h3>
              <p style="margin:0;font-size:13.8px;color:var(--text-secondary);">${escapeHtml(g.desc)}</p>
            </article>
          `).join('')}
        </div>
      </section>

      <!-- 총괄 가치 & 5대 핵심 가치 + 실천 원칙 -->
      <section class="card" style="margin-bottom:24px;">
        <h2 class="card-title">💎 총괄 가치 & 5대 핵심 가치 <span class="page-badge">p.14~18</span></h2>
        <div class="grid-3" style="margin:12px 0 18px;">
          ${D.overarchingValues.map(v => `
            <div class="criteria-box">
              <strong>인간 · ${escapeHtml(v.name)}</strong>
              <div>${escapeHtml(v.desc)}</div>
            </div>
          `).join('')}
        </div>
        <div class="grid-2" style="margin-bottom:20px;">
          ${D.coreValues.map((v, idx) => `
            <div class="criteria-box" style="display:flex;flex-direction:column;gap:5px;">
              <div style="display:flex;align-items:center;gap:8px;">
                <span class="val-badge val-${v.color}">${idx + 1}. ${escapeHtml(v.name)}</span>
                <strong style="margin:0;">${escapeHtml(v.summary)}</strong>
              </div>
              <div style="color:var(--text-secondary);">${escapeHtml(v.detail)}</div>
            </div>
          `).join('')}
        </div>

        <h3 style="margin:0 0 10px;font-size:16px;font-weight:800;">교육 주체별 실천 원칙</h3>
        <div class="tabs" style="margin-bottom:14px;">
          <button class="tab-btn ${state.rolePrincipleTab === 'teacher' ? 'active' : ''}" data-role-tab="teacher">교사 (p.17)</button>
          <button class="tab-btn ${state.rolePrincipleTab === 'student' ? 'active' : ''}" data-role-tab="student">학생 (p.16)</button>
          <button class="tab-btn ${state.rolePrincipleTab === 'parent' ? 'active' : ''}" data-role-tab="parent">학부모 (p.18)</button>
        </div>
        <div class="grid-2">
          ${roleData.items.map(it => `
            <div class="criteria-box">
              <div style="margin-bottom:6px;">${valueBadgeHtml(it.value)} <strong style="display:inline;margin-left:4px;">${escapeHtml(it.headline)}</strong></div>
              <ul>${it.bullets.map(b => `<li>${escapeHtml(b)}</li>`).join('')}</ul>
            </div>
          `).join('')}
        </div>
      </section>

      <!-- 관련 법령 & 유용한 링크 -->
      <section class="card">
        <h2 class="card-title">⚖️ 관련 법령 및 공식 참조 링크 <span class="page-badge">p.28, p.81</span></h2>
        <div class="table-wrap" style="margin-top:12px;margin-bottom:14px;">
          <table>
            <thead>
              <tr>
                <th style="width:42%;">법령명</th>
                <th>현장 업무 관련 핵심 근거</th>
              </tr>
            </thead>
            <tbody>
              ${D.legalReferences.map(l => `
                <tr>
                  <td><strong>${escapeHtml(l.name)}</strong></td>
                  <td>${escapeHtml(l.note)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
        ${D.usefulLinks.map(u => `
          <div class="callout success" style="margin:0;">
            <strong>🔗 <a href="${u.url}" target="_blank" rel="noopener noreferrer" style="text-decoration:underline;">${escapeHtml(u.name)} ↗</a></strong> — ${escapeHtml(u.desc)}
          </div>
        `).join('')}
      </section>
    `;
  }

  // ==================== RENDER & BIND ====================

  function bindViewEvents() {
    const content = document.getElementById('appContent');

    // Quick search chips on Home
    content.querySelectorAll('[data-quick-search]').forEach(btn => {
      btn.addEventListener('click', () => {
        const q = btn.getAttribute('data-quick-search');
        const input = document.getElementById('globalSearch');
        input.value = q;
        renderSearchResults(q);
        input.focus();
      });
    });

    // Inline level switchers inside content
    content.querySelectorAll('.level-btn[data-level]').forEach(btn => {
      btn.addEventListener('click', () => setLevel(btn.getAttribute('data-level')));
    });

    // Wizard checkboxes
    const wizPrivacy = document.getElementById('wizPrivacy');
    const wizCurriculum = document.getElementById('wizCurriculum');
    const wizGenAi = document.getElementById('wizGenAi');
    if (wizPrivacy) {
      wizPrivacy.addEventListener('change', e => {
        state.wizard.privacy = e.target.checked;
        render();
      });
      wizCurriculum.addEventListener('change', e => {
        state.wizard.curriculum = e.target.checked;
        render();
      });
      wizGenAi.addEventListener('change', e => {
        state.wizard.genAi = e.target.checked;
        render();
      });
    }

    // Practice tabs
    content.querySelectorAll('[data-practice-tab]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.practiceTab = btn.getAttribute('data-practice-tab');
        render();
      });
    });

    // Checklist tabs & checks
    content.querySelectorAll('[data-cl-tab]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.checklistTab = btn.getAttribute('data-cl-tab');
        render();
      });
    });

    content.querySelectorAll('[data-unit-tab]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.adoptionUnitTab = btn.getAttribute('data-unit-tab');
        render();
      });
    });

    content.querySelectorAll('[data-check-id]').forEach(cb => {
      cb.addEventListener('change', e => {
        const id = cb.getAttribute('data-check-id');
        state.checks[id] = e.target.checked;
        saveChecks();
        render();
      });
    });

    const resetBtn = document.getElementById('resetChecklistBtn');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        const items = getActiveChecklistItems();
        items.forEach(it => { delete state.checks[it.id]; });
        saveChecks();
        render();
        showToast('현재 체크리스트가 초기화되었습니다.');
      });
    }

    const printClBtn = document.getElementById('printChecklistBtn');
    if (printClBtn) {
      printClBtn.addEventListener('click', () => window.print());
    }

    const customForm = document.getElementById('customItemForm');
    if (customForm) {
      customForm.addEventListener('submit', e => {
        e.preventDefault();
        const input = document.getElementById('customItemInput');
        const val = input.value.trim();
        if (!val) return;
        const unit = state.adoptionUnitTab;
        if (!state.customItems[unit]) state.customItems[unit] = [];
        state.customItems[unit].push({ id: `custom-${unit}-${Date.now()}`, text: val });
        saveCustomItems();
        render();
        showToast('우리 학교/교실 고민 항목이 추가되었습니다.');
      });
    }

    content.querySelectorAll('[data-del-custom]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.preventDefault();
        e.stopPropagation();
        const id = btn.getAttribute('data-del-custom');
        const unit = state.adoptionUnitTab;
        state.customItems[unit] = (state.customItems[unit] || []).filter(i => i.id !== id);
        delete state.checks[id];
        saveCustomItems();
        saveChecks();
        render();
      });
    });

    // Template copy buttons
    content.querySelectorAll('[data-copy-tpl]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-copy-tpl');
        const tpl = D.studentParentGuides.templates.find(t => t.id === id);
        if (tpl) copyText(tpl.contentByLevel[state.level], tpl.title);
      });
    });

    const copyStudentSixBtn = document.getElementById('copyStudentSixBtn');
    if (copyStudentSixBtn) {
      copyStudentSixBtn.addEventListener('click', () => {
        const text = `[${LEVEL_LABELS[state.level]} 학생 생성형 AI 6대 핵심 가이드]\n` +
          D.studentParentGuides.studentSixGuides.map(g => `${g.num}. ${g.key}: ${g[state.level]}`).join('\n');
        copyText(text, '학생 6대 핵심 가이드');
      });
    }

    const copyParentGuideBtn = document.getElementById('copyParentGuideBtn');
    if (copyParentGuideBtn) {
      copyParentGuideBtn.addEventListener('click', () => {
        const pg = D.studentParentGuides.parentGuides[state.level];
        const text = `[${LEVEL_LABELS[state.level]} 학부모 가정 지도 수칙 — ${pg.slogan}]\n` +
          pg.points.map((p, i) => `${i + 1}. ${p}`).join('\n');
        copyText(text, '학부모 지도 수칙');
      });
    }

    // Safety filter tabs
    content.querySelectorAll('[data-safety-filter]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.safetyFilter = btn.getAttribute('data-safety-filter');
        render();
      });
    });

    // Glossary filter & Role tabs
    content.querySelectorAll('[data-glossary-filter]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.glossaryFilter = btn.getAttribute('data-glossary-filter');
        render();
      });
    });

    content.querySelectorAll('[data-role-tab]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.rolePrincipleTab = btn.getAttribute('data-role-tab');
        render();
      });
    });
  }

  function updateShellUI() {
    // Active nav highlight
    document.querySelectorAll('[data-nav]').forEach(el => {
      el.classList.toggle('active', el.getAttribute('data-nav') === state.route);
    });

    // Level switcher highlight
    document.querySelectorAll('.sidebar .level-btn').forEach(btn => {
      btn.classList.toggle('active', btn.getAttribute('data-level') === state.level);
    });

    document.getElementById('topbarLevelLabel').textContent = LEVEL_LABELS[state.level];
  }

  function render() {
    const content = document.getElementById('appContent');
    const views = {
      home: renderHome,
      adoption: renderAdoption,
      practice: renderPractice,
      checklist: renderChecklist,
      templates: renderTemplates,
      safety: renderSafety,
      glossary: renderGlossary
    };
    const fn = views[state.route] || renderHome;
    content.innerHTML = fn();
    updateShellUI();
    bindViewEvents();
  }

  function setLevel(lvl, rerender = true) {
    if (!LEVEL_LABELS[lvl]) return;
    state.level = lvl;
    localStorage.setItem(STORAGE_KEYS.level, lvl);
    if (rerender) {
      render();
      showToast(`🏫 ${LEVEL_LABELS[lvl]} 맞춤 모드로 전환되었습니다.`);
    } else {
      updateShellUI();
    }
  }

  function navigate(route) {
    const valid = ['home', 'adoption', 'practice', 'checklist', 'templates', 'safety', 'glossary'];
    const target = valid.includes(route) ? route : 'home';
    state.route = target;
    if (window.location.hash !== `#${target}`) {
      window.location.hash = `#${target}`;
    }
    closeMobileSidebar();
    render();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function openMobileSidebar() {
    document.getElementById('sidebar').classList.add('open');
    document.getElementById('sidebarBackdrop').classList.add('open');
  }

  function closeMobileSidebar() {
    document.getElementById('sidebar').classList.remove('open');
    document.getElementById('sidebarBackdrop').classList.remove('open');
  }

  // Init Global Listeners
  function init() {
    window.addEventListener('hashchange', () => {
      const hash = window.location.hash.replace('#', '') || 'home';
      state.route = hash;
      closeMobileSidebar();
      render();
      window.scrollTo({ top: 0 });
    });

    document.querySelectorAll('.sidebar .level-btn').forEach(btn => {
      btn.addEventListener('click', () => setLevel(btn.getAttribute('data-level')));
    });

    document.getElementById('topbarLevelIndicator').addEventListener('click', () => {
      const order = ['elementary', 'middle', 'high'];
      const next = order[(order.indexOf(state.level) + 1) % order.length];
      setLevel(next);
    });

    document.getElementById('openSidebarBtn').addEventListener('click', openMobileSidebar);
    document.getElementById('closeSidebarBtn').addEventListener('click', closeMobileSidebar);
    document.getElementById('sidebarBackdrop').addEventListener('click', closeMobileSidebar);

    document.getElementById('printBtn').addEventListener('click', () => window.print());

    const searchInput = document.getElementById('globalSearch');
    const searchClear = document.getElementById('searchClearBtn');
    searchInput.addEventListener('input', e => renderSearchResults(e.target.value));
    searchClear.addEventListener('click', () => {
      searchInput.value = '';
      renderSearchResults('');
      searchInput.focus();
    });

    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') {
        document.getElementById('searchResultsPanel').hidden = true;
        closeMobileSidebar();
      }
    });

    const initialHash = window.location.hash.replace('#', '') || 'home';
    state.route = initialHash;
    render();
  }

  init();
})();
