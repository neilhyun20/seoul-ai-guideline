# AI·에듀테크 공교육 교사 업무 가이드 (웹 앱)

서울특별시교육청 창의미래교육과 **『AI·에듀테크 공교육 도입 및 활용 가이드라인 v1.0』(2026년 2월)** 내용을 학교 교원이 수업·평가·학운위·행정 업무에서 빠르게 참조할 수 있도록 제작한 정적 웹 앱입니다.

빌드 과정(Node.js 등) 없이 순수 HTML/CSS/JS로 구성되어 **GitHub Pages**에 올리기만 하면 즉시 배포되며, 스마트폰에서도 "홈 화면에 추가"로 앱처럼 사용할 수 있습니다.

## 주요 기능
1. **학교급 맞춤 보기 (초등 / 중등 / 고등)**: 선택 상태가 자동 저장되어 도입 가이드·체크리스트·안내문이 학교급에 맞게 전환됩니다.
2. **통합 실시간 검색**: `학운위`, `만 14세`, `생기부`, `에듀집`, `할루시네이션`, `바이브 코딩` 등 업무 키워드로 원본 PDF 쪽수(`p.XX`)와 함께 즉시 검색합니다.
3. **학습지원 소프트웨어 학운위 심의 판별기**: 3가지 체크만으로 학운위 심의 대상 여부, 개인정보 보호법 5대 필수 기준(`edzip.kr`), 회의 7일 전 공고, 개인정보 사전 동의(별개 필수) 절차를 안내합니다.
4. **수업·과제·평가·행정·바이브 코딩 실무 가이드**: 영역별 실천해요(✅) / 주의해요(⚠️) 기준과 교사 7대 핵심 가이드를 제공합니다.
5. **저장·인쇄 가능한 자가점검 체크리스트**: 교사용 활용 전·중·후 점검표, 단위별(학교/학년·교과/교사) 도입 점검표(우리 학교 고민 직접 추가 가능), 생성형 AI 도입 성찰 질문(Q1~Q4)을 지원합니다.
6. **안내문·기안 문구 원클릭 복사**: 수업 전 칠판 수칙, 수행평가 허용 범위 공지, 가정통신문(e-알리미), 학운위 기안용 체크 문구를 복사 버튼 하나로 바로 사용할 수 있습니다.
7. **7대 위험 상황 대응 매뉴얼 & 용어·가치·법령 사전**: 유해 콘텐츠 노출 시 즉각 대응 절차, 범용 AI vs 교육용 AI 비교표, AI·에듀테크 관계도, 12대 핵심 용어, 5대 핵심 가치 및 관련 법령 7종을 수록했습니다.

---

## GitHub Pages 배포 방법 (5분 완성)

### 방법 1: Git 설치 없이 웹에서 바로 업로드하기 (가장 쉬움)
1. [GitHub](https://github.com)에 로그인 후 우측 상단 **`+` → `New repository`**를 클릭합니다.
2. 저장소 이름(예: `seoul-ai-guideline`)을 입력하고 **Public** 선택 후 **`Create repository`**를 클릭합니다.
3. 생성된 화면에서 **`uploading an existing file`** 링크를 클릭합니다.
4. `ai-guideline-app` 폴더 **안의 모든 파일**(`index.html`, `styles.css`, `app.js`, `data.js`, `manifest.json`, `icon.svg`, `.nojekyll`, `README.md`)을 드래그 앤 드롭한 뒤 **`Commit changes`**를 누릅니다.
5. 저장소 상단 **`Settings` → 좌측 메뉴 `Pages`**로 이동합니다.
6. **Build and deployment → Branch**에서 **`main`** / **`/ (root)`**를 선택하고 **`Save`**를 클릭합니다.
7. 1~2분 뒤 상단에 생성된 주소(`https://<깃허브아이디>.github.io/<저장소이름>/`)로 접속합니다.

### 방법 2: Git CLI로 배포하기
```bash
cd "C:\Users\user\Desktop\연수 자료\ai-guideline-app"
git init
git add .
git commit -m "Initial deploy: AI·에듀테크 교사 업무 가이드 웹 앱"
git branch -M main
git remote add origin https://github.com/<깃허브아이디>/<저장소이름>.git
git push -u origin main
```
이후 GitHub 저장소의 **Settings → Pages → Branch: `main` / `/ (root)` → Save**를 설정하면 배포가 완료됩니다.

---

## 파일 구성
- `index.html`: 앱 메인 화면 및 PWA 연결
- `styles.css`: 반응형(PC·모바일) 및 A4 인쇄 스타일시트
- `data.js`: 가이드라인 v1.0 전체 구조화 데이터 (원본 PDF 쪽수 포함)
- `app.js`: 통합 검색, 학운위 심의 판별기, 체크리스트(localStorage), 클립보드 복사 로직
- `manifest.json`, `icon.svg`: 모바일 홈 화면 설치(PWA) 설정
- `.nojekyll`: GitHub Pages 정적 파일 그대로 서빙 설정
