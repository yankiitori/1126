# WaterTouch · Experiment 08

양손의 손끝으로 카메라 영상에 물결을 일으키는 브라우저 실험.

`npm run dev` → https://localhost:5178 및 터미널의 Network URL · `npm run build` → dist/

로컬 HTTPS 인증서는 `.certs/`, mkcert 도구는 `.tools/`에 보관하며 Git에서 제외합니다. 최초 실행 시 `npm run https:trust`로 인증기관 신뢰를 등록하세요. IP가 변경되면 다음 개발 서버 시작 시 인증서를 자동 재발급합니다. 다른 PC에서는 공개 `.certs/rootCA.pem`만 신뢰할 수 있는 루트 인증기관으로 가져오고, 같은 네트워크에서 출력된 Network 주소로 접속하세요. 비밀키는 공유하지 마세요.

카메라 시작을 누르고 권한을 허용하세요. 양손의 엄지부터 새끼손가락까지 총 10개의 끝점을 MediaPipe Hand Landmarker로 추적합니다. Web Worker에서 모델을 실행하며, GPU 초기화 실패 시 CPU로 전환합니다. 물 표면은 감쇠하는 2차원 파동 방정식을 시뮬레이션하고 WebGL이 표면 기울기에 따라 카메라 영상을 굴절시킵니다. 손끝 사이의 이동 경로를 보간해 연속적인 물살을 만듭니다.

물결 세기를 조정하거나 손끝 표시를 끌 수 있습니다. 마우스와 터치로도 체험할 수 있습니다. 카메라를 끄거나 페이지를 떠나면 촬영을 중단합니다. 카메라 영상은 전송하거나 저장하지 않습니다. 최초 실행 시 CDN에서 MediaPipe 0.10.21과 Google 모델을 내려받으므로 인터넷 연결이 필요합니다. HTTPS 또는 localhost, WebGL과 모듈 Worker를 지원하는 최신 브라우저가 필요합니다.

모델은 2개의 손을 인식하도록 설정했습니다. 손가락이 겹치거나 프레임 밖으로 나가면 추적 정확도가 낮아질 수 있습니다. 실제 손과 표면의 물리적인 접촉이나 깊이를 측정하지 않으며, 인식된 손끝을 가상의 수면 접점으로 사용합니다.

공식 API: https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker/web_js

## Digital Nature / Snow

홈에서 `water.html` (기존 WaterTouch와 별빛) 또는 `snow.html`을 선택합니다. 각 화면의 예제 선택 링크로 홈에 돌아올 수 있습니다.

Snow는 별도 Worker에서 MediaPipe Hand Landmarker(양손 검지), Face Landmarker(입술 13/14 및 78/308), Selfie Segmenter(HumanSeg 전경 신뢰도 마스크)를 실행합니다. 검지가 구름 경계로 진입하면 해당 구름의 강설 시간이 늘어납니다. 마우스/터치와 키보드로도 구름 버튼을 사용할 수 있습니다.

눈의 물리는 화면에 투영한 HumanSeg 마스크의 부호 있는 거리장으로 충돌 위치와 표면 법선을 구합니다. 고정 120 Hz 시간 간격, 중력, 공기 저항, 법선 충격량, 정지/운동 마찰과 눈 입자끼리의 접촉을 계산합니다. 몸이 물러나 지지가 사라지거나 경사가 가팔라지면 눈이 떨어집니다. 최대 1,100개 입자와 42초 수명을 사용합니다. 실제 3D 깊이·재질 마찰을 측정하는 것은 아니며 2D 카메라 윤곽을 이용한 물리 시뮬레이션입니다.

눈이 내릴 때 입을 벌리면 입 위치에 안개 마스크가 누적됩니다. 마스크 내부에는 흐려진 카메라/눈 영상과 반투명 흰색을 합성합니다. 검지 경로를 연속 선분으로 지워 그림을 그릴 수 있습니다. 안개는 지수 감쇠로 사라지며 마지막 입김 생성 후 16초 안에 완전히 지워집니다. 화면 크기를 바꾸거나 리셋하면 마스크를 지웁니다.

공식 API: https://ai.google.dev/edge/mediapipe/solutions/vision/image_segmenter/web_js · https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker/web_js

## cap

홈의 세 번째 카드 또는 `cap.html`에서 실행합니다. 기존 WaterTouch와 Snow 파일 및 효과는 유지합니다.

참고 이미지의 빨강·노랑·초록 패널, 파란 챙, 구슬과 파란 프로펠러를 Three.js 0.160.1의 실제 조명·깊이가 있는 메시로 모델링했습니다. MediaPipe Face Landmarker의 얼굴 변환 행렬을 반사된 카메라 좌표에 맞추고, 머리 위치·너비와 자세에 맞춰 모자를 배치합니다. 고개 좌우 회전·기울임·이동이 반복되면 별을 방출하고 프로펠러 회전을 시작합니다. 회전은 얼굴이 보이는 동안 지속되며 효과 초기화로 멈출 수 있습니다.

양손은 MediaPipe Hand Landmarker로 추적합니다. 네 손가락의 펴짐과 엄지 벌어짐, 랜드마크 방향 및 handedness를 함께 사용해 펼친 손바닥을 추정합니다. 손바닥 방향은 handedness와 3D 손바닥 법선을 사용합니다. 손바닥이 카메라를 향한 상태가 3프레임 이어져야 활성화되고, 손등·옆면으로 바뀌면 새 슬라임 생성을 즉시 멈춥니다. 각 손바닥과 혀에는 별도의 무지개 슬라임 흐름을 만듭니다.

MediaPipe 기본 얼굴 모델은 혀 전용 랜드마크를 제공하지 않으므로, 혀는 입 벌림과 입술 아래 중앙의 분홍색 돌출 영역을 주변 피부색과 비교해 추정합니다. 연속 프레임으로 검증하지만 조명, 피부/입술 색, 화장에 따라 오인식 또는 미검출이 가능합니다. 단순히 입을 벌리는 것만으로 활성화하지 않도록 검사합니다. 영상 처리는 Worker 안에서 수행하며 영상은 서버에 보내지 않습니다. 최초 실행에는 Three.js와 MediaPipe CDN 및 모델 다운로드를 위한 인터넷 연결이 필요합니다.

검증: 공식 손 이미지의 양손 랜드마크 인식, 얼굴 이미지의 3D 모자 정렬 및 미소의 혀 오인식 억제, 가상 카메라 모델 실행/해제, 합성 고개 흔들기→별/회전 및 양손/혀→세 슬라임 흐름, 작은 추적 떨림 억제, 혀 돌출 색 영역과 입 벌림 구분을 확인했습니다. 실제 사용자의 혀·손 동작에 대한 실시간 정확도는 별도 확인이 필요합니다.


### cap 손바닥 방향 및 점도 수정

이전 손 방향 부호가 반대여서 손등을 손바닥으로 판단하던 오류를 수정했습니다. 기존 검증 사진 `right_hands.jpg`도 양손의 손등 사진임을 재확인했고, 해당 사진의 양손 모두 차단하는 회귀 검사를 추가로 수행했습니다. 합성 좌표로 오른손/왼손의 손바닥, 손등, 옆면과 쥔 손도 구분해 검증했습니다.

`cap-slime.js`는 점성 항력과 옆 방향 결합을 적용합니다. 약한 중력으로 느리게 늘어지는 굵은 젤, 손바닥의 덩어리, 길이가 다른 세 줄기, 무거운 방울 끝과 광택·작은 기포를 렌더링합니다. 무지개색은 가는 독립 줄무늬 대신 젤 표면의 연속적인 색 그라데이션으로 유지합니다. 생성이 멈춘 뒤 잔여 젤은 떨어지며 4.8초 내에 사라집니다.

### 잡기·늘리기·던지기 / 여러 사람

슬라임 시작점의 둥근 받침을 제거했습니다. 모자에 맞춘 빨강·주황·노랑·초록·청록·파랑·보라 원색 그라데이션을 사용합니다.

손바닥으로 생성한 슬라임은 손가락을 접거나 옆으로 주먹을 쥐면 잡힌 상태가 됩니다. 약한 탄성·감쇠를 가진 질량이 손보다 늦게 따라오며, 22개 노드의 Verlet/거리 제약으로 늘어나는 젤을 계산합니다. 잡은 두 손 사이의 젤은 거리에 따라 가늘어집니다. 다른 사람에게 연결된 손끼리는 다리를 만들지 않습니다. 손이 사라지거나 놓으면 남은 젤은 떨어져 소멸합니다. 처음부터 보이는 주먹이나 손등은 새 젤을 만들지 않습니다.

던지기는 펼친 손을 150ms 이상 유지한 다음, 손의 크기가 약 19% 이상 작아지는 후퇴 단계와 1.5초 안에 32% 이상 커지는 빠른 접근 단계가 순서대로 나와야 인식합니다. 실제 절대 깊이를 측정하는 대신 손바닥의 랜드마크 크기 변화를 원근 깊이 단서로 씁니다. 1.6초 재사용 대기와 작은 변화 억제를 적용했습니다. 인식되면 화면에 큰 젤 덩어리가 팽창해 붙고, 주름·광택·흐르는 줄기를 표현하며 약 6.5초 안에 아래로 흘러 사라집니다.

그룹 모드는 최대 10개의 얼굴과 20개의 손을 인식하도록 설정했습니다. 얼굴마다 안정된 ID, 모자 메시, 자세 보간, 고개 흔들기 상태, 프로펠러와 별 발생 상태를 따로 유지합니다. 입/혀 효과도 각 얼굴에서 나옵니다. 여러 모자는 동일한 메시 자원을 공유해 복제합니다. 손 ID는 위치와 handedness를 사용해 이어가며, 가까운 얼굴을 추정 소유자로 연결합니다. 겹침·가림·아주 작은 얼굴이나 손은 추적이 끊기거나 연결이 바뀔 수 있습니다.

`npm test`: 잡기 전제, 손등/맨주먹 억제, 후퇴→접근 던지기 순서와 재사용 대기, 작은 추적 떨림, 손 소실, 사람 간 분리를 검사합니다. 브라우저에서는 얼굴 사진 3장이 있는 영상에서 세 얼굴 인식과 모자를 확인했고, 합성 손 동작으로 잡기/늘리기/던지기→화면 부착→흘러내림/소멸, 원색 렌더링과 탄성 계산의 안정성을 검증했습니다.

## 고무 인간

홈의 네 번째 카드 또는 `rubber.html`에서 실행합니다. 카메라를 시작한 뒤 얼굴 위에서 엄지와 검지를 맞대고 움직이면 해당 얼굴 텍스처를 잡아당깁니다. 손가락을 벌리거나 손 추적이 끊기면 감쇠 스프링으로 복귀합니다. 두 손을 지원하며 얼굴은 한 명을 추적합니다.

96 × 96 WebGL 메시와 부드러운 감쇠 필드로 늘어나는 곡면을 만듭니다. 평소에는 카메라 영상을 그대로 보여 주며, 얼굴을 잡아 늘릴 때만 변형된 텍스처를 덧그립니다. 인식은 Worker에서 실행합니다. HTTPS와 카메라 권한, 최초 모델 다운로드를 위한 인터넷 연결이 필요합니다.

`npm test`로 기존 cap 동작과 고무 변형의 잡기 위치, 곡선 감쇠, 탄성 복귀 및 두 손 합성을 확인합니다. 실제 카메라 제스처는 밝은 조명에서 확인해 주세요.

### 고무 인간 모델 로딩 호환성

MediaPipe 0.10.21의 WASM 로더는 `importScripts()`를 사용하므로 `rubber-worker.js`는 classic Worker로 생성합니다. Vision API는 Worker 안에서 동적 `import()`로 불러옵니다. Worker를 `type: 'module'`로 변경하면 모델 초기화가 실패합니다. 준비 화면에는 얼굴/손 모델 로딩 단계를 표시하고, 실제 오류 상세는 브라우저 콘솔에 남깁니다.

## Supabase 포스트잇 방명록

홈 우상단 **방명록** 버튼으로 `guestbook.html`에 이동합니다. 이름(20자)과 글(500자)을 작성하면 Supabase에 저장한 결과가 즉시 포스트잇으로 표시됩니다. 다른 방문자의 새 글은 Supabase Realtime으로 받습니다. 최신 30개부터 표시하고 **이전 방명록 더 보기**로 더 읽을 수 있습니다. 실시간 연결이 지연되면 30초마다 확인하며, 탭으로 돌아오거나 네트워크가 복구되어도 새 글을 확인합니다.

### 1. Supabase SQL 실행 — 프로젝트 소유자가 한 번 진행

1. [Supabase Dashboard](https://supabase.com/dashboard)에서 Project URL이 `https://rtihwwawgjfnlfnxjmwu.supabase.co`인 프로젝트를 엽니다.
2. 왼쪽 **SQL Editor** → **New query**를 누릅니다.
3. [supabase/guestbook.sql](./supabase/guestbook.sql)의 전체 내용을 복사해 붙여넣고 **Run**을 누릅니다.
4. 성공 표시를 확인합니다. **Table Editor**에서 `public.guestbook_entries` 테이블과 `id`, `name`, `message`, `created_at` 열이 생겼는지 확인합니다.
5. SQL이 테이블의 RLS, 공개 SELECT/INSERT 정책, Realtime publication까지 설정합니다. 추가 서버나 로그인 설정은 필요 없습니다. 다시 실행해도 기존 글을 삭제하지 않습니다.

브라우저 공개 키에는 테이블을 만드는 관리 권한이 없기 때문에 이 SQL 실행은 소유자가 Dashboard에서 해야 합니다. 테이블 생성 전에는 방명록 화면에 설정 안내가 표시됩니다.

### 2. 연결 정보 — 이미 반영됨

[guestbook-config.js](./guestbook-config.js)에 전달받은 Project URL과 `sb_publishable_` 키를 반영했습니다. 별도의 `.env`나 GitHub Secrets 설정은 필요 없습니다. 이 파일은 브라우저에 공개되며, RLS와 데이터베이스 권한이 접근을 제어합니다. `secret` 또는 `service_role` 키로 바꾸지 마세요.

Supabase SDK 2.120.0과 MIT 라이선스는 `vendor/`에 포함되어 있어 실행 시 SDK용 CDN에 연결하지 않습니다. 데이터 읽기/쓰기와 실시간 연결은 Supabase에 직접 연결합니다.

### 3. 로컬 확인

```sh
npm --prefix watertouch test
npm --prefix watertouch run build
npm --prefix watertouch run dev
```

개발 서버가 출력한 Local 주소를 열고 홈 우상단의 **방명록**을 누릅니다. 기존 Digital Nature HTTPS 개발 서버를 사용합니다.

### 4. GitHub Pages 배포

기존 `.github/workflows/deploy-pages.yml`은 최상위 놀이터를 빌드하고 있었습니다. 선택한 **Digital Nature**가 배포되도록 `npm --prefix watertouch run build`와 `watertouch/dist`로 수정했습니다. 이 workflow가 동작하면 저장소 루트의 Pages 화면은 Digital Nature가 됩니다.

1. GitHub 저장소 **Settings → Pages → Build and deployment → Source**가 **GitHub Actions**인지 확인합니다.
2. 변경한 소스 파일만 커밋하고 `main`에 푸시합니다. 다른 프로젝트의 작업은 함께 커밋하지 않아도 됩니다. 저장소 루트에서 다음 명령을 사용할 수 있습니다.

   ```sh
   git add .github/workflows/deploy-pages.yml watertouch/guestbook* watertouch/supabase/guestbook.sql watertouch/vendor watertouch/index.html watertouch/nature.css watertouch/build.mjs watertouch/serve.mjs watertouch/package.json watertouch/README.md
   git commit -m "Add Digital Nature Supabase guestbook"
   git push origin main
   ```

3. 저장소 **Actions → Deploy to GitHub Pages**에서 배포 성공을 확인합니다. 이미 커밋을 푸시한 경우 **Run workflow**로 재배포할 수도 있습니다.
4. 사이트: <https://yankiitori.github.io/1126/>. 방명록 직접 주소: <https://yankiitori.github.io/1126/guestbook.html>. 이 주소는 배포 후 활성화됩니다. 파일과 링크가 상대 경로이므로 Pages의 `/1126/` 하위 경로에서도 동작합니다.

방명록은 main에 커밋·푸시하여 GitHub Pages에 배포했습니다. 빌드는 정적 파일만 생성하며, 배포 서버는 GitHub Pages와 Supabase 두 곳입니다.

### 5. 실제 저장 및 실시간 확인

1. 방명록에 이름과 글을 입력하고 **작성하기**를 누릅니다. 새 포스트잇이 즉시 생기는지 확인합니다.
2. 새로고침해 같은 글이 남아 있는지 확인합니다.
3. 다른 브라우저 또는 휴대폰에서 방명록을 열어두고 글을 작성합니다. 다른 화면에도 새로고침 없이 같은 포스트잇이 한 번만 생기는지 확인합니다.
4. Supabase **Table Editor → guestbook_entries**에서 같은 행을 확인합니다.
5. 실시간 반영이 안 되면 **Database → Publications → supabase_realtime**에서 `guestbook_entries`가 포함됐는지 확인합니다. SQL이 이미 이 설정을 수행합니다.

오류가 나면 화면의 안내를 먼저 확인하세요. 테이블 관련 안내는 SQL 전체 실행, 권한 관련 안내는 SQL의 RLS와 GRANT 설정 재실행으로 점검합니다. 저장 실패 시 입력은 지워지지 않으며, 저장 응답이 유실된 후 재시도해도 같은 UUID를 사용해 중복 생성을 방지합니다. 글은 HTML로 실행하지 않고 텍스트로 표시합니다.

### 운영

로그인 없이 누구나 읽고 작성할 수 있는 공개 방명록입니다. 방문자는 기존 글을 수정·삭제하거나 작성 시간을 지정할 수 없습니다. 관리자는 Supabase Table Editor에서 부적절한 글을 삭제할 수 있습니다. 삭제 내역은 방명록 페이지를 새로 열면 반영됩니다. 공개 쓰기 권한 자체는 자동 작성이나 도배를 제한하지 않으므로 필요해지면 Supabase 안에서 추가 제한을 설계할 수 있습니다.

참고: [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security), [Postgres Changes](https://supabase.com/docs/guides/realtime/postgres-changes), [브라우저 직접 연결](https://supabase.com/kb/faqs/database/frontend-without-backend).


### 인터넷 코어 테마와 손그림 방명록

방명록 페이지는 꽃무늬 타일, 파스텔 메뉴, 창 형태의 작성 칸, 좌우 사이드바를 사용하는 초기 개인 홈페이지 스타일입니다. 홈의 큰 배너와 상단 탭에서 들어올 수 있습니다. **텍스트로 쓰기 / 펜으로 그리기** 중 선택하고 이름을 입력한 뒤 작성하세요. 펜은 마우스·터치를 지원하며 6가지 색상, 3가지 굵기, 지우개, 되돌리기, 전체 지우기를 제공합니다. 그림 설명은 선택 사항입니다.

기존 데이터베이스에는 [guestbook-drawing.sql](./supabase/guestbook-drawing.sql)을 SQL Editor에서 한 번 실행합니다. 새 프로젝트는 업데이트된 [guestbook.sql](./supabase/guestbook.sql) 전체를 실행하면 됩니다. 공개 키로 그림용 열을 읽을 수 있는지와 INSERT 권한은 배포 전 확인합니다.

그림은 외부 이미지 URL이나 HTML 대신 검증된 펜 좌표·굵기·색상의 JSON으로 저장합니다. 기존 텍스트 방명록은 유지됩니다. 빈 그림은 제출할 수 없고, 저장 실패 시 작성 내용은 남아 있습니다. 선 400개·좌표 6,000개·직렬화 140KB의 상한을 두며, 저장된 그림을 다시 그릴 때도 같은 검증을 적용합니다. 별도 Storage 버킷이나 서버는 사용하지 않습니다.
