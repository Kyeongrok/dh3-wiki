// data/*.json 으로 위키 페이지(src/content/docs/…)와 옆 목록(src/sidebar.json)을 짓는다.
// 손으로 쓴 글(index.mdx, guides/)은 건드리지 않는다 — 지은 폴더(discoveries · items · sponsors · cities)만 지우고 다시 짓는다.
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { BASE } from '../site.config.mjs';

const read = name => JSON.parse(readFileSync(join('data', `${name}.json`), 'utf8')).Data;
const DOCS = 'src/content/docs';

const discoveries = read('discoveries').Discoveries;
const discoveryText = read('discovery-descriptions').Descriptions;
const hints = read('hints').Hints;
const items = read('items').Items;
const itemText = read('item-descriptions').Descriptions;
const sponsors = [...read('sponsors').Sponsors, ...read('sponsors-added').Sponsors];
const cities = read('cities').Cities;
const cityExe = read('cities-exe');
const nations = read('nations').Nations;
const { Buildings: buildings, LanguageNames: languages } = read('buildings');

const DISCOVERY_CATS = ['지리', '역사', '보물', '종교', '교역품', '미신', '생물', '민족'];
const DISCOVERY_DIRS = ['geography', 'history', 'treasure', 'religion', 'trade', 'superstition', 'creature', 'ethnicity'];
const ITEM_CATS = ['발명품', '선물·보석', '항해도구', '무기', '방어구', '교역품·미술품', '조각상', '서적·유물', '동물'];
const ITEM_DIRS = ['invention', 'gift', 'navigation', 'weapon', 'armor', 'art', 'statue', 'book', 'animal'];
const FIRST_YEAR = 1480;

// 원본 후원자 표에서 직업 번호 → 직업 · 경칭을 배운다(더한 후원자는 이 두 칸이 없다).
const jobOf = new Map();
for (const s of sponsors) if (s.Job) jobOf.set(s.JobCode, { job: s.Job, honorific: s.Honorific });

const cityName = id => cities.find(c => c.Id === id)?.Name ?? `도시 ${id}`;
const nationName = id => id === 0 ? '포르투갈 왕국' : nations.find(n => n.Id === id)?.Name ?? `나라 ${id}`;
const buildingName = (city, code) => buildings.find(b => b.City === city && b.Code === code)?.Name ?? `건물 ${code}`;
const bits = (mask, names) => names.filter((_, i) => (mask & (1 << i)) !== 0);
const won = n => `${n.toLocaleString('ko-KR')}닢`;
const link = (path, text) => `[${text}](${BASE}/${path}/)`;
const img = (path, alt) => `![${alt}](${BASE}/img/${path})`;
const imgExists = path => existsSync(join('public/img', path));

function page(path, title, body, order, extra = '') {
  const file = join(DOCS, `${path}.md`);
  mkdirSync(join(file, '..'), { recursive: true });
  const front = [`title: ${JSON.stringify(title)}`, `sidebar:`, `  order: ${order}`];
  if (extra) front.push(extra);
  writeFileSync(file, `---\n${front.join('\n')}\n---\n\n${body.trim()}\n`);
}

function table(rows) {
  return ['| 항목 | 값 |', '|---|---|', ...rows.filter(r => r[1] !== undefined && r[1] !== '').map(([k, v]) => `| ${k} | ${v} |`)].join('\n');
}

for (const dir of ['discoveries', 'items', 'sponsors', 'cities']) rmSync(join(DOCS, dir), { recursive: true, force: true });

// ── 발견물 ──────────────────────────────────────────────
const itemById = new Map(items.map(i => [i.Id, i]));
const discoveryPath = d => `discoveries/${DISCOVERY_DIRS[d.Category] ?? 'etc'}/${d.Id}`;
for (const d of discoveries) {
  const hint = hints.find(h => h.Discovery === d.Hint && d.Hint >= 0);
  const item = d.ItemId >= 0 ? itemById.get(d.ItemId) : null;
  const picture = d.Picture >= 0 && imgExists(`dstill/D${d.Picture}.png`) ? img(`dstill/D${d.Picture}.png`, d.Name) : '';
  const body = [
    picture,
    discoveryText[d.Id] ?? '',
    '## 정보',
    table([
      ['분류', DISCOVERY_CATS[d.Category]],
      ['보수', won(d.Reward)],
      ['증거품', item ? link(itemPath(item), item.Name) : '없음'],
      ['찾는 곳', d.OnLand ? '육지' : '바다'],
      ['처음부터 열림', d.OpenAtStart ? '예' : '아니오 (힌트나 계약이 있어야 함)'],
      ['한 번만 발견', d.Once ? '예' : '아니오'],
    ]),
    hint ? `## 힌트 — ${hint.Name}\n\n${table([['등급', `${hint.Grade}`], ['자금', won(hint.Funds)], ['기한', `${hint.Deadline}년`]])}\n\n> ${hint.Text}` : '',
  ];
  page(discoveryPath(d), d.Name, body.join('\n\n'), d.Id);
}

// ── 아이템 ──────────────────────────────────────────────
function itemPath(i) { return `items/${ITEM_DIRS[i.Category] ?? 'etc'}/${i.Id}`; }
const fromDiscovery = new Map(discoveries.filter(d => d.ItemId >= 0).map(d => [d.ItemId, d]));
for (const i of items) {
  const pic = `item/item-${String(i.Pic).padStart(3, '0')}.png`;
  const found = fromDiscovery.get(i.Id);
  const body = [
    i.Pic >= 0 && imgExists(pic) ? img(pic, i.Name) : '',
    itemText[i.Id] ?? '',
    '## 정보',
    table([
      ['분류', ITEM_CATS[i.Category]],
      ['사는 값', i.BuyList > 0 ? won(i.BuyList) : '팔지 않음'],
      ['파는 값', i.SellList > 0 ? won(i.SellList) : ''],
      ['얻는 곳', found ? `발견물 ${link(discoveryPath(found), found.Name)}의 증거품` : ''],
    ]),
  ];
  page(itemPath(i), i.Name, body.join('\n\n'), i.Id);
}

// ── 후원자 ──────────────────────────────────────────────
const sponsorPath = s => `sponsors/${s.Index}`;
for (const s of sponsors) {
  const job = s.Job ?? jobOf.get(s.JobCode)?.job ?? '';
  const face = s.Face >= 9000 && imgExists(`face/male-${s.Face}.png`) ? img(`face/male-${s.Face}.png`, s.Name) : '';
  const appear = FIRST_YEAR + (s.Appear ?? 0);
  const body = [
    face,
    table([
      ['직업', job],
      ['나라', nationName(s.Nation)],
      ['자리', `${link(`cities/${s.City}`, cityName(s.City))} ${buildingName(s.City, s.Building)}`],
      ['나오는 해', `${appear}년`],
      ['물러나는 해', s.Retire > 0 ? `${s.Retire}년` : ''],
      ['안목', `${s.Eye}`],
      ['인심', `${s.Closeness}`],
      ['재력', won(s.Wealth)],
      ['취향', bits(s.Tastes, DISCOVERY_CATS).join(' · ') || '없음'],
      ['언어', bits(s.Languages, languages).join(' · ')],
    ]),
    s.Index >= 81 ? ':::note\n원본에 없는, 리메이크에서 더한 후원자입니다.\n:::' : '',
  ];
  page(sponsorPath(s), s.Name, body.join('\n\n'), s.Index);
}

// ── 도시 ────────────────────────────────────────────────
for (const c of cities) {
  const here = buildings.filter(b => b.City === c.Id).sort((a, b) => a.Code - b.Code);
  const seated = sponsors.filter(s => s.City === c.Id);
  const nation = cityExe.Nations?.[c.Id];
  const body = [
    table([
      ['문화권', c.Culture || '—'],
      ['처음 나라', nation !== undefined && nation >= 0 ? nationName(nation) : ''],
      ['위도 · 경도', `${c.Latitude} · ${c.Longitude}`],
      ['규모', cityExe.Scales?.[c.Id] !== undefined ? `${cityExe.Scales[c.Id]}` : ''],
      ['도서관', c.HasLibrary ? '있음' : '없음'],
      ['조합', c.HasGuild ? '있음' : '없음'],
    ]),
    here.length ? `## 건물\n\n${here.map(b => `- ${b.Name} (${b.Kind})${b.Discovery >= 0 ? ` — 발견물 ${link(discoveryPath(discoveries.find(d => d.Id === b.Discovery) ?? { Category: 0, Id: b.Discovery }), discoveries.find(d => d.Id === b.Discovery)?.Name ?? b.Discovery)}` : ''}`).join('\n')}` : '',
    seated.length ? `## 후원자\n\n${seated.map(s => `- ${link(sponsorPath(s), s.Name)} — ${buildingName(c.Id, s.Building)}`).join('\n')}` : '',
  ];
  page(`cities/${c.Id}`, c.Name, body.join('\n\n'), c.Id);
}

// ── 전체 목록 페이지 ────────────────────────────────────
// 첫 화면 카드가 가는 곳 — 갈래마다 표 하나. 옆 목록에서는 각 갈래 맨 위 「전체 목록」이다.
function listPage(path, title, intro, sections) {
  const body = [intro, ...sections.map(([head, header, rows]) =>
    `## ${head}

| ${header.join(' | ')} |
|${header.map(() => '---').join('|')}|
${rows.map(r => `| ${r.join(' | ')} |`).join('\n')}`)];
  page(`${path}/index`, title, body.join('\n\n'), 0, '  label: 전체 목록');
}
listPage('discoveries', '발견물', `발견물 ${discoveries.length}가지 — 분류마다 보수 차례입니다.`,
  DISCOVERY_CATS.map((cat, c) => [cat, ['이름', '보수', '증거품'],
    discoveries.filter(d => d.Category === c).sort((a, b) => b.Reward - a.Reward)
      .map(d => [link(discoveryPath(d), d.Name), won(d.Reward), d.ItemId >= 0 && itemById.get(d.ItemId) ? itemById.get(d.ItemId).Name : '']) ]));
listPage('items', '아이템', `아이템 ${items.length}가지.`,
  ITEM_CATS.map((cat, c) => [cat, ['이름', '사는 값', '파는 값'],
    items.filter(i => i.Category === c).map(i => [link(itemPath(i), i.Name), i.BuyList > 0 ? won(i.BuyList) : '', i.SellList > 0 ? won(i.SellList) : '']) ]));
listPage('sponsors', '후원자', `후원자 ${sponsors.length}명.`,
  [['전체', ['이름', '도시', '직업', '안목', '재력', '취향'],
    sponsors.map(s => [link(sponsorPath(s), s.Name), cityName(s.City), s.Job ?? jobOf.get(s.JobCode)?.job ?? '', `${s.Eye}`, won(s.Wealth), bits(s.Tastes, DISCOVERY_CATS).join(' · ')]) ]]);
const cultures = [...new Set(cities.map(c => c.Culture || '기타'))];
listPage('cities', '도시', `도시 ${cities.length}곳 — 문화권마다.`,
  cultures.map(cu => [cu, ['도시', '도서관', '후원자'],
    cities.filter(c => (c.Culture || '기타') === cu).map(c => [link(`cities/${c.Id}`, c.Name), c.HasLibrary ? '있음' : '', sponsors.filter(s => s.City === c.Id).map(s => s.Name).join(', ')]) ]));

// ── 옆 목록 ─────────────────────────────────────────────
const group = (label, dirs, names, root) => ({
  label, collapsed: true,
  items: [{ label: '전체 목록', link: `/${root}/` }, ...dirs.map((d, i) => ({ label: names[i], collapsed: true, items: [{ autogenerate: { directory: `${root}/${d}` } }] }))],
});
const sidebar = [
  { label: '안내', items: [{ label: '처음에', link: '/' }] },
  group('발견물', DISCOVERY_DIRS, DISCOVERY_CATS, 'discoveries'),
  group('아이템', ITEM_DIRS, ITEM_CATS, 'items'),
  { label: '후원자', collapsed: true, items: [{ autogenerate: { directory: 'sponsors' } }] },
  { label: '도시', collapsed: true, items: [{ autogenerate: { directory: 'cities' } }] },
];
writeFileSync('src/sidebar.json', JSON.stringify(sidebar, null, 2));
console.log(`지었습니다: 발견물 ${discoveries.length} · 아이템 ${items.length} · 후원자 ${sponsors.length} · 도시 ${cities.length}`);
