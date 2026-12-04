# OPC-Training · Pattern to Mask

BLN → TDLO → OPC → ORC → MRC → MDP / Mask Exposure를 동일한 레이아웃으로 이어 보여주는 한국어 교육 페이지입니다. 빌드와 패키지 설치 없이 GitHub Pages에서 실행됩니다.

## 실행과 배포

```sh
python3 -m http.server 8080
```

http://localhost:8080 에서 확인합니다. GitHub 저장소의 Settings → Pages → Deploy from a branch → main → / (root)를 선택하면 정적 페이지로 배포됩니다. 파일 경로는 모두 상대 경로입니다.

## 공정 애니메이션

- 단계 또는 세부 공정을 클릭하면 자동 재생하며, 끝나면 반복합니다. 화면 자체를 클릭해도 해당 공정을 다시 재생합니다. BLN에는 슬라이더나 가로 이동 전환이 없습니다. 다른 단계의 슬라이더는 특정 프레임을 멈춰 볼 때 사용합니다.
- BLN: 12개 drawn layer를 사용하는 Boolean network입니다. 큰 slab에서 cut을 NOT으로 제거하고, seed와 window를 AND 연산하여 ㄴ자·작은/큰 contact·line/space 5줄을 추출합니다. 좌표 grid에서 실제 Boolean 결과의 경계를 추적합니다.
- TDLO: 마주 보는 이웃 edge의 space를 측정하고 edge별 bias 표를 적용합니다. 가까운 곳(<75 nm)은 +4 nm, 중간(<140 nm)은 +8 nm, 먼 곳/열린 곳은 +12 nm로 이동합니다. 같은 polygon에서도 edge별 이동량이 달라지며 표의 활성 행과 연결됩니다. 글로벌 bias 슬라이더는 없습니다.
- OPC: edge dissection 후 segment가 서로 다른 거리로 이동합니다. 연결부도 직교로 구성해 hammerhead와 serif를 포함한 Manhattan mask를 만듭니다. Aerial image → threshold contour → 돋보기 EPE 측정 → correction을 반복합니다.
- Aerial image: ORC에서는 mask transmission을 raster화하고 Gaussian PSF로 convolution합니다. OPC에서는 mask correction factor에 대해 보정된 교육용 응답 모델을 적용하고 target의 signed distance로 intensity field를 만듭니다. +12 → +3 → −2 → +0.1 nm의 residual에 해당하는 실제 contour를 생성합니다. 두 영상 모두 같은 scalar field의 threshold 0.48에서 marching squares로 contour를 추출하며, EPE는 target edge control point와 추출 contour의 최근접점 사이 signed distance로 측정합니다. 계산 결과는 약 +11.99, +3.02, −1.97, +0.09 nm이며 화면에는 소수 첫째 자리까지 표시합니다.
- ORC: 첫 4초에 입력 OPC 레이아웃을 보여준 뒤, 예시 dose 결함을 주입한 aerial field에서 missing contact, necking, SRAF print를 순차적으로 확대합니다.
- MRC: 동일한 mask의 SRAF 폭, line-end 간격, corner/notch를 차례로 측정합니다. Rule limit은 교육용 예시입니다.
- MDP: fracture → E-beam data → mask exposure. Resist, absorber, Mo/Si 50쌍(100층), substrate가 붙어 있는 isometric block을 표시합니다. 마스크 패턴 내부의 shot만 선택해 빔을 이동시키며 음각을 드러냅니다. 노광 이후 현상·식각을 압축한 개념 애니메이션입니다.

## 검증

```sh
node --check app.js
node tests/geometry.cjs
```

Boolean의 8개 polygon 구성, signed offset, 보정 프레임별 Manhattan 경계, aerial scalar field와 contour, ORC 결함, 클릭 자동 재생, 전체 단계 렌더링을 검증합니다.

## 파일과 한계

`index.html`: 구조 · `style.css`: 스타일 · `app.js`: geometry 및 애니메이션 · `tests/geometry.cjs`: geometry / interaction smoke checks.

실제 GDS 파싱이나 공정 보정 엔진은 아닙니다. 광학 영상은 Gaussian 및 calibrated signed-distance 기반 설명용 모델이며, dose·threshold·EPE·제작 rule은 실제 공정값을 나타내지 않습니다. EUV 반사형 마스크의 층 구성과 음각은 개념도이며 두께/비율은 실제와 다릅니다. 화면의 빛나는 선은 전자빔 경로의 표현입니다. Google Fonts 연결이 없으면 시스템 폰트로 표시됩니다.
