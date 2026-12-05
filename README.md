# YNWA LFC Planner – 경기 결과 데이터

이 저장소는 LFC Planner 앱(https://ynwa-lfc.netlify.app)이 읽는 리버풀 경기 결과 파일을 자동으로 갱신해요.

- `scripts/update-results.mjs` — football-data.org에서 리버풀 시즌 경기(일정·결과)를 받아 `data/results.json`에 저장
- `.github/workflows/update-results.yml` — 30분마다 자동 실행, 결과가 바뀌었을 때만 저장
- `data/results.json` — 앱이 읽는 결과 파일
- `scripts/notify.mjs` — OneSignal로 휴대폰 알림 발송 (경기 결과, 킥오프 약 1시간 전). 보낸 기록은 `data/notified.json`
- `app/` — Netlify에 올리는 앱 파일 원본

## 처음 한 번 설정
1. football-data.org에서 무료 API 토큰 받기
2. 이 저장소 **Settings → Secrets and variables → Actions → New repository secret**
   - Name: `FOOTBALL_DATA_TOKEN`
   - Secret: 받은 토큰
3. 휴대폰 알림용: Secret `ONESIGNAL_REST_API_KEY` 추가 (OneSignal → Settings → Keys & IDs)
4. **Actions** 탭 → **Update LFC results** → **Run workflow**로 한 번 실행

## 참고
- 저장소는 **Public**이어야 앱이 결과 파일을 읽을 수 있어요.
- 무료 플랜은 프리미어리그·챔피언스리그 경기를 다뤄요. FA컵·리그컵 결과는 앱이 다른 무료 소스에서 따로 가져와요.
- 새 시즌이 되면 워크플로의 `SEASON` 값(기본 2026)을 바꾸면 돼요.
