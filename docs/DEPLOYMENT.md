# STEP 08 — GitHub Pages 정적 배포

## 배포 구조

- 공개 소스 저장소: `yoona980706-tech/agtactics-public-demo` (첫 공개 push 뒤 원격에서 재확인)
- 호스팅: GitHub Pages, public repository의 Actions 기반 배포
- 공개 대상: `npm run build`가 allowlist로 생성한 `dist/`의 HTML/CSS/JS 정적 파일 8개만
- 실제 운영 서버, Node API, 파일 저장소, Google Sheets, 계정/토큰, 공식 브랜드 이미지: 배포하지 않음
- GitHub Actions workflow: `.github/workflows/pages.yml`; `main` push마다 테스트→공개 스캔→정적 빌드→Pages artifact 업로드→배포

GitHub Pages는 공개 저장소를 요구하는 GitHub Free 계정에서 정적 사이트를 게시할 수 있습니다. GitHub Pages는 상업 거래 또는 상용 SaaS를 위한 무료 호스팅으로 쓰지 않습니다. 본 사이트는 합성 데이터만 사용하는 학업용 체험·소스 공개 프로젝트입니다. 사용량·약관은 GitHub 정책에 따릅니다.

## 보안 경계

GitHub Pages는 이 프로젝트의 `public/_headers` 파일을 HTTP 응답 헤더로 적용하지 않습니다. 따라서 `index.html`의 CSP meta policy를 사용해 외부 연결(`connect-src 'none'`), 스크립트 소스, 이미지 소스 등을 제한합니다. meta 정책에서는 `frame-ancestors` 같은 응답 헤더 전용 방어를 완전히 대체할 수 없으므로, 페이지에는 민감한 데이터·인증 기능을 두지 않습니다. `localStorage`는 현재 브라우저 프로필 내 저장일 뿐 인증·다중 사용자 경계가 아닙니다.

GitHub Pages는 저장소의 Git 이력과 소스 파일도 공개합니다. Git commit 대상은 `.gitignore`를 적용한 공개 프로젝트 안의 검토된 텍스트·코드·라이선스·문서와 Pages workflow로 한정합니다. 다음 자료는 넣지 않습니다.

- `~/agtactics-final`, `~/agtactics-mvp`의 파일·코드·실제 프로젝트 통계
- Excel/CSV/Google Sheets 데이터 또는 ID, 선수·상대 팀 이름, 출전/득점 기록
- 인증·비밀값, 비공개 로그, audit/workspace/candidate 파일, 로컬 workflow JSON 영수증
- 사용권이 확인되지 않은 공식 로고, 스폰서, 유니폼 이미지

## 공개 및 배포 확인 절차

1. `gh auth status`로 현재 인증 소유자를 확인하고, 중복 저장소가 없는지 확인합니다.
2. 공개 데모 경로에서만 Git 초기화, 명시 파일 검토, 최초 commit 및 public repository push를 수행합니다.
3. GitHub Pages 설정을 `workflow`로 지정하고 `main` branch workflow를 실행합니다.
4. GitHub Actions의 test/scan/build/deploy 결과를 모두 성공 상태로 원격에서 읽어 확인합니다.
5. 예상 Pages URL `https://<owner>.github.io/agtactics-public-demo/`에서 200 응답, 상대 경로 모듈/스타일 파일, meta CSP, 앱 정적 기능을 확인합니다.
6. API 경로가 없는 것과 공개 파일이 allowlist의 정적 앱으로 한정됨을 확인합니다.
7. 브라우저 화면·PNG 최종 시각검수는 운영자가 직접 수행합니다. 자동화 에이전트는 운영자 브라우저 프로필 잠금을 우회하지 않습니다.

## 비용

이 배포에는 유료 API, 도메인 구매, VM, DB, Workers/Functions가 필요하지 않습니다. GitHub Pages와 공개 저장소 workflow 사용에 추가 요금이 설정되지 않도록 구성합니다. 계정별 약관/사용량이나 선택된 별도 유료 플랜은 이 작업에서 변경하거나 결제하지 않습니다.

## 공식 참고문서

- GitHub Pages 커스텀 workflow: https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages
- Pages publishing source/artifact: https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site
- Pages 제한 및 허용 용도: https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits
- GitHub Free에서 Pages 저장소 공개 요건: https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site
