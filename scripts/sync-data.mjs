// cds-helper 저장소의 표(exe-tables)와 그림(asset)을 이 위키로 베껴 온다.
// 쓰는 법: node scripts/sync-data.mjs [cds-helper 경로]   (기본 ../cds/cds-helper)
// 베낀 것은 저장소에 넣어 둔다 — GitHub Actions 가 cds-helper 없이도 빌드할 수 있게.
import { cpSync, mkdirSync, existsSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';

const src = resolve(process.argv[2] ?? '../cds/cds-helper');
if (!existsSync(join(src, 'exe-tables'))) {
  console.error(`exe-tables 를 못 찾았습니다: ${src}`);
  process.exit(1);
}

const tables = [
  'discoveries', 'discovery-descriptions', 'hints', 'items', 'item-descriptions',
  'sponsors', 'sponsors-added', 'cities', 'cities-exe', 'nations', 'buildings', 'goods', 'trade-posts', 'market-goods', 'persons-added', 'person-templates',
];
mkdirSync('data', { recursive: true });
for (const t of tables) cpSync(join(src, 'exe-tables', `${t}.json`), join('data', `${t}.json`));
// 인물 표(281명)는 exe-tables 가 아니라 CdsHelper/persons.json 에 같이 깔린다.
cpSync(join(src, 'CdsHelper', 'persons.json'), join('data', 'persons.json'));

// 그림 — 발견물(dstill), 아이템(item), 더한 후원자 얼굴(face).
const pics = [['asset/dstill', 'public/img/dstill'], ['asset/item', 'public/img/item'], ['asset/face', 'public/img/face']];
for (const [from, to] of pics) {
  mkdirSync(to, { recursive: true });
  for (const f of readdirSync(join(src, from)).filter(n => /\.(png|jpg)$/i.test(n)))
    cpSync(join(src, from, f), join(to, f));
}
// 원본 후원자 얼굴은 게임 자료(MALE.CDS · FEMALE.CDS)에서 그림으로 뽑는다.
execFileSync('python', ['-I', 'scripts/export_faces.py', src], { stdio: 'inherit' });
console.log(`베꼈습니다: 표 ${tables.length}개, 그림 폴더 ${pics.length}개`);
