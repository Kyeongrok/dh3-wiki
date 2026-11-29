// data/*.json 으로 위키 페이지(src/content/docs/…)와 옆 목록(src/sidebar.json)을 짓는다.
// 손으로 쓴 글(index.mdx, guides/)은 건드리지 않는다 — 지은 폴더(discoveries · items · goods · sponsors · cities)만 지우고 다시 짓는다.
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
const { Items: goods, CategoryNames: GOODS_CATS } = read('goods');
const trade = read('trade-posts');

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

// 후원자 얼굴 — 원본은 export_faces.py 가, 더한 것(9000~)은 sync-data.mjs 가 public/img/face 에 둔다.
const facePath = s => `face/${s.IsFemale ? 'female' : 'male'}-${s.Face}.png`;
// 상세 페이지 얼굴은 두 배(160x192)로, 점을 살려 키운다 — 원본 80x96 은 페이지에서 너무 작다.
const faceImg = s => imgExists(facePath(s))
  ? `<img src="${BASE}/img/${facePath(s)}" alt="${s.Name}" width="160" height="192" style="image-rendering:pixelated" />`
  : '';

// 도시는 문화권 폴더 아래에 둔다 — 옆 목록이 문화권 > 도시로 묶인다(요청).
const CULTURES = [...new Set(cities.map(c => c.Culture || '기타'))];
const cityPath = id => {
  const c = cities.find(x => x.Id === id);
  return `cities/cu${CULTURES.indexOf(c?.Culture || '기타')}/${id}`;
};
// 표 · 목록 안에 넣는 작은 얼굴(40x48).
const faceSmall = s => imgExists(facePath(s))
  ? `<img src="${BASE}/img/${facePath(s)}" alt="" width="40" height="48" style="display:inline-block;vertical-align:middle;margin:0 .4em 0 0;image-rendering:pixelated" />`
  : '';

// ── 교역소 — 앱의 TradePost.RowsOf 와 같은 셈 ─────────────
// 지역 공통품 5칸(그 도시 특산품과 같은 것은 빠지고 칸도 안 먹는다) + 그 도시 특산품 + 딸린 내륙 도시의 특산품.
const COMMON_SLOTS = 5;
const goodsName = k => goods.find(g => g.Id === k)?.Name ?? `교역품 ${k}`;
const hasTradePost = city => buildings.some(b => b.City === city && b.Kind === '교역소');
function tradeRows(city) {
  const rows = [];
  const region = trade.Region?.[city] ?? -1;
  const special = trade.Special?.[city] ?? -1;
  if (region >= 0) {
    let cell = 0;
    for (const kind of trade.Common?.[region] ?? []) {
      if (kind === special) continue;
      if (cell++ >= COMMON_SLOTS) break;
      rows.push({ kind, from: city, price: trade.Prices?.[kind]?.[region], special: false });
    }
  }
  if (special >= 0) rows.push({ kind: special, from: city, price: trade.SpecialPrice?.[city], special: true });
  for (const inland of trade.Inland?.[city] ?? []) {
    const k = trade.Special?.[inland] ?? -1;
    if (k >= 0) rows.push({ kind: k, from: inland, price: trade.SpecialPrice?.[inland], special: true });
  }
  return rows;
}
const tradeByCity = new Map(cities.filter(c => hasTradePost(c.Id)).map(c => [c.Id, tradeRows(c.Id)]));
const goodsPath = g => `goods/c${g.Category}/${g.Id}`;

// 위도 · 경도 — 게임 지도는 2500 x 1250 칸이고 가운데 줄이 적도 · 본초 자오선이다(WorldMapHost.SpotText 와 같은 셈).
const MAP_W = 2500, MAP_H = 1250;
const latOf = y => 90 - y * 180 / MAP_H;
const lonOf = x => (((x % MAP_W) + MAP_W) % MAP_W) * 360 / MAP_W - 180;
const ns = v => `${v >= 0 ? '북위' : '남위'} ${Math.abs(v).toFixed(0)}`;
const ew = v => `${v >= 0 ? '동경' : '서경'} ${Math.abs(v).toFixed(0)}`;
const cityLatLon = c => `${ns(c.Latitude)} · ${ew(c.Longitude)}`;
// 넓은 곳(신대륙처럼 칸이 많은 것)은 범위로, 좁은 곳은 가운데 한 점으로 적는다.
function areaLatLon(d) {
  const wide = d.X2 - d.X1 > 12 || d.Y2 - d.Y1 > 12;
  if (!wide) return `${ns(latOf((d.Y1 + d.Y2) / 2))} · ${ew(lonOf((d.X1 + d.X2) / 2))}`;
  const lat = [latOf(d.Y2), latOf(d.Y1)].map(v => v.toFixed(0)), lon = [lonOf(d.X1), lonOf(d.X2)].map(v => v.toFixed(0));
  return `위도 ${lat[0]}–${lat[1]} · 경도 ${lon[0]}–${lon[1]} (넓은 지역)`;
}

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

for (const dir of ['discoveries', 'items', 'sponsors', 'cities', 'goods', 'persons']) rmSync(join(DOCS, dir), { recursive: true, force: true });

// ── 발견물 ──────────────────────────────────────────────
const itemById = new Map(items.map(i => [i.Id, i]));
const discoveryPath = d => `discoveries/${DISCOVERY_DIRS[d.Category] ?? 'etc'}/${d.Id}`;

// 찾는 곳 — 바다 · 육지 자리면 위도 · 경도, 도시 건물이면 그 도시, 도시에 들어서면 찾는 것이면 그 도시다.
function placeOf(d, linked = true) {
  const cityRef = c => linked ? link(cityPath(c.Id), c.Name) : c.Name;
  if (d.X1 >= 0) return areaLatLon(d);
  const b = buildings.find(x => x.Discovery === d.Id);
  const city = b ? cities.find(c => c.Id === b.City) : null;
  if (city) return `${cityRef(city)} ${b.Name} (${cityLatLon(city)})`;
  const at = (cityExe.Discoveries ?? []).findIndex(list => list.includes(d.Id));
  const entry = at >= 0 ? cities.find(c => c.Id === at) : null;
  if (entry) return `${cityRef(entry)}에 들어서면 (${cityLatLon(entry)})`;
  return '';
}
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
      ['위치', placeOf(d)],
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
// 시장이 내놓는 아이템 — 도시마다 여덟 칸(게임 도시 구조체 +0x3C, 앱의 Market.StockOf).
const marketStock = read('market-goods').Stock;
const marketCities = new Map();
marketStock.forEach((list, city) => {
  for (const id of list) {
    if (!marketCities.has(id)) marketCities.set(id, []);
    marketCities.get(id).push(city);
  }
});
for (const i of items) {
  const pic = `item/item-${String(i.Pic).padStart(3, '0')}.png`;
  const found = fromDiscovery.get(i.Id);
  const sold = marketCities.get(i.Id) ?? [];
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
    sold.length
      ? `## 파는 도시\n\n그 도시 시장에서 삽니다. 값은 도시 시세에 따라 달라집니다.\n\n| 도시 | 위도 · 경도 |\n|---|---|\n${sold.map(c => {
          const city = cities.find(x => x.Id === c);
          return `| ${link(cityPath(c), city?.Name ?? c)} | ${city ? cityLatLon(city) : ''} |`;
        }).join('\n')}`
      : '',
  ];
  page(itemPath(i), i.Name, body.join('\n\n'), i.Id);
}

// ── 후원자 ──────────────────────────────────────────────
const sponsorPath = s => `sponsors/${s.Index}`;
for (const s of sponsors) {
  const job = s.Job ?? jobOf.get(s.JobCode)?.job ?? '';
  const face = faceImg(s);
  const appear = FIRST_YEAR + (s.Appear ?? 0);
  const body = [
    face,
    table([
      ['직업', job],
      ['나라', nationName(s.Nation)],
      ['자리', `${link(cityPath(s.City), cityName(s.City))} ${buildingName(s.City, s.Building)}`],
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
      ['위도 · 경도', cityLatLon(c)],
      ['규모', cityExe.Scales?.[c.Id] !== undefined ? `${cityExe.Scales[c.Id]}` : ''],
      ['도서관', c.HasLibrary ? '있음' : '없음'],
      ['조합', c.HasGuild ? '있음' : '없음'],
    ]),
    here.length ? `## 건물\n\n${here.map(b => `- ${b.Name} (${b.Kind})${b.Discovery >= 0 ? ` — 발견물 ${link(discoveryPath(discoveries.find(d => d.Id === b.Discovery) ?? { Category: 0, Id: b.Discovery }), discoveries.find(d => d.Id === b.Discovery)?.Name ?? b.Discovery)}` : ''}`).join('\n')}` : '',
    seated.length ? `## 후원자\n\n${seated.map(s => `- ${faceSmall(s)}${link(sponsorPath(s), s.Name)} — ${buildingName(c.Id, s.Building)}`).join('\n')}` : '',
    marketStock[c.Id]?.length
      ? `## 시장에서 파는 아이템\n\n| 아이템 | 분류 | 사는 값 |\n|---|---|---|\n${marketStock[c.Id].map(id => {
          const it = itemById.get(id);
          return it ? `| ${link(itemPath(it), it.Name)} | ${ITEM_CATS[it.Category] ?? ''} | ${it.BuyList > 0 ? won(it.BuyList) : ''} |` : `| 아이템 ${id} | | |`;
        }).join('\n')}`
      : '',
    tradeByCity.get(c.Id)?.length
      ? `## 교역소에서 파는 교역품\n\n| 교역품 | 분류 | 기준가 | 비고 |\n|---|---|---|---|\n${tradeByCity.get(c.Id).map(r => {
          const g = goods.find(x => x.Id === r.kind);
          const note = r.special ? (r.from === c.Id ? '특산품' : `${link(cityPath(r.from), cityName(r.from))} 특산품`) : '';
          return `| ${g ? link(goodsPath(g), g.Name) : goodsName(r.kind)} | ${g ? GOODS_CATS[g.Category] : ''} | ${r.price ?? ''} | ${note}${trade.Gate?.[r.kind] === false ? ' (처음에는 안 팖)' : ''} |`;
        }).join('\n')}`
      : '',
  ];
  page(cityPath(c.Id), c.Name, body.join('\n\n'), c.Id);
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
  DISCOVERY_CATS.map((cat, c) => [cat, ['이름', '위치', '보수', '증거품'],
    discoveries.filter(d => d.Category === c).sort((a, b) => b.Reward - a.Reward)
      .map(d => [link(discoveryPath(d), d.Name), placeOf(d, false), won(d.Reward), d.ItemId >= 0 && itemById.get(d.ItemId) ? itemById.get(d.ItemId).Name : '']) ]));
listPage('items', '아이템', `아이템 ${items.length}가지.`,
  ITEM_CATS.map((cat, c) => [cat, ['이름', '사는 값', '파는 값', '파는 도시'],
    items.filter(i => i.Category === c).map(i => [link(itemPath(i), i.Name), i.BuyList > 0 ? won(i.BuyList) : '', i.SellList > 0 ? won(i.SellList) : '',
      (marketCities.get(i.Id) ?? []).map(cityName).join(', ')]) ]));
listPage('sponsors', '후원자', `후원자 ${sponsors.length}명.`,
  [['전체', ['이름', '도시', '직업', '안목', '재력', '취향'],
    sponsors.map(s => [faceSmall(s) + link(sponsorPath(s), s.Name), cityName(s.City), s.Job ?? jobOf.get(s.JobCode)?.job ?? '', `${s.Eye}`, won(s.Wealth), bits(s.Tastes, DISCOVERY_CATS).join(' · ')]) ]]);
const cultures = CULTURES;
listPage('cities', '도시', `도시 ${cities.length}곳 — 문화권마다.`,
  cultures.map(cu => [cu, ['도시', '위도 · 경도', '도서관', '후원자'],
    cities.filter(c => (c.Culture || '기타') === cu).map(c => [link(cityPath(c.Id), c.Name), cityLatLon(c), c.HasLibrary ? '있음' : '', sponsors.filter(s => s.City === c.Id).map(s => s.Name).join(', ')]) ]));

// ── 항해사 ──────────────────────────────────────────────
// 인물 표(281명, CdsHelper/persons.json)와 더한 인물(persons-added.json, 286번부터) — 직업 · 나라 · 얼굴은 인물 밑표에서.
const personTable = JSON.parse(readFileSync(join('data', 'persons.json'), 'utf8').replace(/^﻿/, ''));
const templates = read('person-templates').Rows;
const added = read('persons-added').People;
const ADDED_FIRST = 286;
const ABILITIES = ['체력', '지력', '무력', '매력', '운', '신앙심'];
const SKILLS = ['항해술', '운용술', '검술', '포술', '사격술', '의학', '웅변', '측량', '역사학', '회계', '조선기술', '신학', '과학'];
const HIRE = { 0: '역사 항해자', 1: '대화만', 2: '고용 가능', 4: '누적 캐릭터' };
const JOBS = [...new Set(templates.map(t => t.JobName).filter(Boolean))];
const personName = p => p.First && p.Last ? `${p.First}·${p.Last}` : p.First || p.Last;
const people = [
  ...personTable.People.filter(p => p.Id < 276 && personName(p) && !/^\d+$/.test(personName(p)))
    .map(p => ({ ...p, t: templates.find(t => t.Id === p.Id) })),
  ...added.map((p, i) => ({ ...p, Id: ADDED_FIRST + i, t: { Nation: p.Nation, JobName: p.JobName, Face: p.Face, Female: p.Female } }))
    .filter(p => p.Appear !== 0),
].filter(p => p.t);
const personPath = p => `persons/j${Math.max(0, JOBS.indexOf(p.t.JobName))}/${p.Id}`;
const personFace = p => `face/${p.t.Female ? 'female' : 'male'}-${p.t.Face}.png`;
const born = p => personTable.Year - p.Age;
for (const p of people) {
  const face = imgExists(personFace(p))
    ? `<img src="${BASE}/img/${personFace(p)}" alt="${personName(p)}" width="160" height="192" style="image-rendering:pixelated" />` : '';
  const skills = p.Skills.map((v, i) => [SKILLS[i], v]).filter(([n, v]) => n && v > 0 && v < 255);
  const langs = p.Languages.map((v, i) => [languages[i], v]).filter(([n, v]) => n && v > 0 && v < 255);
  const from = born(p) + 18, to = born(p) + 60;
  const body = [
    face,
    table([
      ['직업', p.t.JobName],
      ['나라', nationName(p.t.Nation)],
      ['상태', HIRE[p.Hire] ?? ''],
      ['태어난 해', `${born(p)}년`],
      ['등장 연도', `${from}년 (18살)`],
      ['물러나는 해', `${to}년 (60살)`],
      ['처음 자리', p.City >= 0 ? `${link(cityPath(p.City), cityName(p.City))} ${p.Building === 4 ? '술집' : p.Building === 5 ? '여관' : ''}` : '떠돌아다님'],
      ['계약금 밑값', p.Fee > 0 ? won(p.Fee) : ''],
    ]),
    '## 능력\n\n' + table(p.Stats.slice(0, 6).map((v, i) => [ABILITIES[i], `${Math.max(0, v - 1)}`])),
    skills.length ? '## 기능\n\n' + table(skills.map(([n, v]) => [n, `${v}`])) : '',
    langs.length ? '## 언어\n\n' + table(langs.map(([n, v]) => [n, `${v}`])) : '',
    p.Id >= ADDED_FIRST ? `:::note\n원본에 없는, 리메이크에서 더한 항해사입니다.${p.Hire === 1 ? ' 처음에는 이야기만 나눌 수 있고, 1500년부터 이 사람이 술집에서 청하는 부탁을 들어주면 고용할 수 있게 됩니다.' : ''}\n:::` : '',
  ];
  page(personPath(p), personName(p), body.join('\n\n'), p.Id);
}
const faceTiny = p => imgExists(personFace(p))
  ? `<img src="${BASE}/img/${personFace(p)}" alt="" width="40" height="48" style="display:inline-block;vertical-align:middle;margin:0 .4em 0 0;image-rendering:pixelated" />` : '';
listPage('persons', '항해사', `항해사 ${people.length}명 — 직업마다. 무력 · 지력은 게임에서 쓰는 값입니다.`,
  JOBS.map((job, j) => [job, ['이름', '나라', '상태', '무력', '지력', '태어난 해'],
    people.filter(p => p.t.JobName === job).map(p => [faceTiny(p) + link(personPath(p), personName(p)), nationName(p.t.Nation),
      HIRE[p.Hire] ?? '', `${Math.max(0, p.Stats[2] - 1)}`, `${Math.max(0, p.Stats[1] - 1)}`, `${born(p)}`])]).filter(([, , rows]) => rows.length));

// ── 교역품 ──────────────────────────────────────────────
// 어느 도시 교역소에서 파는지 — 지역 공통품 · 특산품을 도시마다 모은다(위 tradeByCity).
const soldIn = new Map();
for (const [city, rows] of tradeByCity)
  for (const r of rows) {
    if (!soldIn.has(r.kind)) soldIn.set(r.kind, []);
    soldIn.get(r.kind).push({ city, ...r });
  }
for (const g of goods) {
  const where = (soldIn.get(g.Id) ?? []).sort((a, b) => (a.price ?? 999) - (b.price ?? 999));
  const pic = `item/item-${String(g.Pic).padStart(3, '0')}.png`;
  const body = [
    g.Pic >= 0 && imgExists(pic) ? img(pic, g.Name) : '',
    table([
      ['분류', GOODS_CATS[g.Category]],
      ['무게', `${g.Weight}`],
      ['처음부터 팖', trade.Gate?.[g.Id] === false ? '아니오 (발견하면 팔기 시작함)' : '예'],
    ]),
    where.length
      ? `## 파는 교역소\n\n기준가가 저렴한 차례입니다. 실제 값은 시세 · 투자 · 도시 상태로 달라집니다.\n\n| 도시 | 위도 · 경도 | 기준가 | 비고 |\n|---|---|---|---|\n${where.map(w => {
          const c = cities.find(x => x.Id === w.city);
          const note = w.special ? (w.from === w.city ? '특산품' : `${cityName(w.from)} 특산품`) : '';
          return `| ${link(cityPath(w.city), c?.Name ?? w.city)} | ${c ? cityLatLon(c) : ''} | ${w.price ?? ''} | ${note} |`;
        }).join('\n')}`
      : '## 파는 교역소\n\n교역소에서 팔지 않습니다.',
  ];
  page(goodsPath(g), g.Name, body.join('\n\n'), g.Id);
}
listPage('goods', '교역품', `교역품 ${goods.length}가지 — 분류마다. 파는 곳 수는 그 교역품을 파는 교역소 수입니다.`,
  GOODS_CATS.map((cat, c) => [cat, ['교역품', '무게', '파는 곳', '가장 저렴한 기준가'],
    goods.filter(g => g.Category === c).map(g => {
      const where = soldIn.get(g.Id) ?? [];
      const cheapest = where.length ? Math.min(...where.map(w => w.price ?? 999)) : null;
      return [link(goodsPath(g), g.Name), `${g.Weight}`, `${where.length}곳`, cheapest ?? ''];
    })]).filter(([, , rows]) => rows.length));

// ── 옆 목록 ─────────────────────────────────────────────
const group = (label, dirs, names, root) => ({
  label, collapsed: true,
  items: [{ label: '전체 목록', link: `/${root}/` }, ...dirs.map((d, i) => ({ label: names[i], collapsed: true, items: [{ autogenerate: { directory: `${root}/${d}` } }] }))],
});
const sidebar = [
  { label: '안내', items: [{ label: '홈', link: '/' }] },
  group('발견물', DISCOVERY_DIRS, DISCOVERY_CATS, 'discoveries'),
  group('아이템', ITEM_DIRS, ITEM_CATS, 'items'),
  group('교역품', GOODS_CATS.map((_, i) => `c${i}`).filter((_, i) => goods.some(g => g.Category === i)),
        GOODS_CATS.filter((_, i) => goods.some(g => g.Category === i)), 'goods'),
  group('항해사', JOBS.map((_, j) => `j${j}`).filter((_, j) => people.some(p => p.t.JobName === JOBS[j])), JOBS.filter(job => people.some(p => p.t.JobName === job)), 'persons'),
  { label: '후원자', collapsed: true, items: [{ autogenerate: { directory: 'sponsors' } }] },
  group('도시', CULTURES.map((_, i) => `cu${i}`), CULTURES, 'cities'),
];
writeFileSync('src/sidebar.json', JSON.stringify(sidebar, null, 2));
console.log(`지었습니다: 발견물 ${discoveries.length} · 아이템 ${items.length} · 교역품 ${goods.length} · 후원자 ${sponsors.length} · 도시 ${cities.length}`);
