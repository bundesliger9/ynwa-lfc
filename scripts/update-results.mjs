// Fetches Liverpool's matches for the season from football-data.org
// and writes data/results.json, which the LFC Planner app reads.
// Runs in GitHub Actions; needs the FOOTBALL_DATA_TOKEN secret.
import { writeFileSync, readFileSync, existsSync } from 'node:fs';

const TOKEN = process.env.FOOTBALL_DATA_TOKEN;
const SEASON = process.env.SEASON || '2026'; // 2026 = the 2026-27 season
const TEAM_ID = 64; // Liverpool FC on football-data.org
const OUT = 'data/results.json';

if (!TOKEN) {
  console.error('FOOTBALL_DATA_TOKEN secret is missing. Add it under Settings > Secrets and variables > Actions.');
  process.exit(1);
}

const res = await fetch(`https://api.football-data.org/v4/teams/${TEAM_ID}/matches?season=${SEASON}`, {
  headers: { 'X-Auth-Token': TOKEN }
});
if (!res.ok) {
  console.error('football-data.org error', res.status, await res.text());
  process.exit(1);
}
const data = await res.json();

const teamName = (t) => {
  const name = (t && (t.name || t.shortName)) || 'TBD';
  if (/liverpool/i.test(name)) return 'Liverpool';
  return (t && t.shortName) || name;
};
const statusOf = (s) => {
  if (s === 'FINISHED' || s === 'AWARDED') return 'FT';
  if (s === 'POSTPONED' || s === 'CANCELLED' || s === 'SUSPENDED') return s;
  return 'NS'; // scheduled, timed or in play: only final scores are published
};

const events = (data.matches || [])
  .map((m) => {
    const finished = statusOf(m.status) === 'FT';
    const ft = (m.score && m.score.fullTime) || {};
    const ht = (m.score && m.score.halfTime) || {};
    return {
      idEvent: 'fd-' + m.id,
      strTimestamp: m.utcDate,
      strHomeTeam: teamName(m.homeTeam),
      strAwayTeam: teamName(m.awayTeam),
      intHomeScore: finished && ft.home != null ? String(ft.home) : null,
      intAwayScore: finished && ft.away != null ? String(ft.away) : null,
      intHomeScoreHT: finished && ht.home != null ? String(ht.home) : null,
      intAwayScoreHT: finished && ht.away != null ? String(ht.away) : null,
      strLeague: (m.competition && m.competition.name) || '',
      strStatus: statusOf(m.status),
      strVenue: m.venue || ''
    };
  })
  .sort((a, b) => a.strTimestamp.localeCompare(b.strTimestamp));

const next = JSON.stringify({ source: 'football-data.org', season: SEASON, events }, null, 1) + '\n';
const prev = existsSync(OUT) ? readFileSync(OUT, 'utf8') : '';
if (prev === next) {
  console.log('No changes.');
} else {
  writeFileSync(OUT, next);
  const done = events.filter((e) => e.strStatus === 'FT').length;
  console.log(`Wrote ${events.length} matches (${done} finished).`);
}
