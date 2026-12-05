// Sends phone notifications through OneSignal:
//  - a result notification once a Liverpool match is finished (win / draw / loss wording)
//  - a kickoff reminder about an hour before each match
// Remembers what it already sent in data/notified.json so nothing is sent twice.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const APP_ID = process.env.ONESIGNAL_APP_ID;
const API_KEY = process.env.ONESIGNAL_REST_API_KEY;
const TEST = process.env.SEND_TEST === 'true';
const SITE = 'https://ynwa-lfc.netlify.app/';
const STATE = 'data/notified.json';
const REMIND_MIN = 75; // send the kickoff reminder when kickoff is at most this many minutes away

if (!APP_ID || !API_KEY) {
  console.log('OneSignal secrets not set, skipping notifications.');
  process.exit(0);
}

const { events = [] } = JSON.parse(readFileSync('data/results.json', 'utf8'));
const firstRun = !existsSync(STATE);
const state = firstRun ? { results: {}, reminders: {} } : JSON.parse(readFileSync(STATE, 'utf8'));
let changed = firstRun;

const kst = (iso) => {
  const d = new Date(new Date(iso).getTime() + 9 * 3600 * 1000).toISOString();
  return { date: d.slice(5, 10).replace('-', '/'), time: d.slice(11, 16) };
};
const comp = (s) => (/champions/i.test(s) ? '챔피언스리그' : /premier/i.test(s) ? '프리미어리그' : s);

async function send(heading, content, tag) {
  for (const segment of ['Total Subscriptions', 'Subscribed Users']) {
    const res = await fetch('https://api.onesignal.com/notifications', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Key ' + API_KEY },
      body: JSON.stringify({
        app_id: APP_ID,
        target_channel: 'push',
        included_segments: [segment],
        headings: { en: heading, ko: heading },
        contents: { en: content, ko: content },
        url: SITE,
        web_push_topic: tag
      })
    });
    const body = await res.text();
    if (res.ok && !/invalid_segments|not found/i.test(body)) {
      console.log('Sent:', heading, '|', body);
      return true;
    }
    console.log('OneSignal answered', res.status, body);
    if (!/segment/i.test(body)) return false;
  }
  return false;
}

if (TEST) {
  await send('⚽ YNWA 알림 테스트', '휴대폰 알림이 잘 도착했어요! 경기 결과와 킥오프 알림이 이렇게 와요.', 'test');
}

const now = Date.now();
const finished = events.filter((e) => e.strStatus === 'FT');
const upcoming = events.filter((e) => e.strStatus === 'NS');

if (firstRun) {
  // Don't announce old results the first time: just remember them.
  finished.forEach((e) => { state.results[e.idEvent] = 1; });
  console.log(`First run: remembered ${finished.length} finished matches.`);
} else {
  for (const e of finished) {
    if (state.results[e.idEvent]) continue;
    state.results[e.idEvent] = 1;
    changed = true;
    if (now - new Date(e.strTimestamp).getTime() > 2 * 86400000) continue; // too old to announce
    const lfcHome = e.strHomeTeam === 'Liverpool';
    const gf = Number(lfcHome ? e.intHomeScore : e.intAwayScore);
    const ga = Number(lfcHome ? e.intAwayScore : e.intHomeScore);
    const score = `${e.strHomeTeam} ${e.intHomeScore}-${e.intAwayScore} ${e.strAwayTeam}`;
    const next = upcoming[0];
    const nextLine = next ? `다음 경기: ${next.strHomeTeam === 'Liverpool' ? next.strAwayTeam : next.strHomeTeam} (${kst(next.strTimestamp).date} ${kst(next.strTimestamp).time})` : '';
    if (gf > ga) {
      await send(`🎉 리버풀 승리! ${score}`, `YNWA! 🔴 앱을 열어 승리 세리머니를 확인하세요 🏆`, e.idEvent);
    } else if (gf === ga) {
      const ht = e.intHomeScoreHT != null ? ` • 전반 ${e.intHomeScoreHT}-${e.intAwayScoreHT}` : '';
      await send(`🤝 무승부 ${score}`, `${comp(e.strLeague)}${ht} • 승점 1점${nextLine ? ' • ' + nextLine : ''}`, e.idEvent);
    } else {
      await send(`경기 종료: ${score}`, nextLine || comp(e.strLeague), e.idEvent);
    }
  }
}

for (const e of upcoming) {
  const mins = (new Date(e.strTimestamp).getTime() - now) / 60000;
  if (mins <= 0 || mins > REMIND_MIN || state.reminders[e.idEvent]) continue;
  state.reminders[e.idEvent] = 1;
  changed = true;
  const t = kst(e.strTimestamp);
  await send(`⏰ 곧 킥오프! ${e.strHomeTeam} vs ${e.strAwayTeam}`, `${comp(e.strLeague)} • ${t.time} (KST) 시작 • 빨간 유니폼 준비! 🔴`, 'ko-' + e.idEvent);
}

if (changed) writeFileSync(STATE, JSON.stringify(state, null, 1) + '\n');
