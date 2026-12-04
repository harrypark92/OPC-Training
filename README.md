# OPC-Training · Pattern to Mask

BLN → TDLO → OPC → ORC → MRC → MDP를 설명하는 한국어 인터랙티브 교육 페이지입니다.

## 로컬 실행

```sh
python3 -m http.server 8080
```

http://localhost:8080 에서 확인합니다. 빌드나 패키지 설치가 필요 없습니다.

## GitHub Pages 배포

이 폴더의 파일을 GitHub 저장소에 업로드한 다음, 저장소의 **Settings → Pages → Build and deployment → Deploy from a branch**에서 `main` 브랜치와 `/ (root)`를 선택합니다. 저장 후 제공되는 Pages URL로 접속합니다.

상대 경로를 사용하므로 `https://사용자.github.io/저장소/`에서도 작동합니다. `.nojekyll` 파일을 포함했습니다.

## 조작 및 구성

- 상단 탭 또는 이전/다음 버튼으로 공정 이동
- 방향키 ← / →로 공정 이동
- BLN: AND / OR / NOT 전환
- TDLO: ACTIVE bias 슬라이더
- OPC: dissection → simulation → EPE check → correction → simulation 반복
- ORC / MRC: 오류 위치 표시
- MDP: fracture → E-beam write → develop / etch 개념도와 CSS 3D EUV mask
- 재생/일시정지와 밝은/어두운 화면 전환
- 작은 화면 대응, 키보드 포커스 표시, 동작 줄이기 설정 지원

교육용 예시이며 실제 GDS 파싱, 광학 시뮬레이션, rule checking 기능은 아닙니다. TDLO 영문 표기는 설명용이며 조직별 용어에 맞춰 `app.js`에서 수정할 수 있습니다. MDP 이후 실제 마스크 제작 단계는 데이터 준비와 구분해 설명합니다.

`index.html`: 페이지 구조 / `style.css`: 디자인 / `app.js`: 콘텐츠 및 SVG 애니메이션

Google Fonts를 불러오며 연결이 없으면 시스템 폰트로 표시합니다.
