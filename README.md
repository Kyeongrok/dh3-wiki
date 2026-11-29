# 대항해시대3 위키

대항해시대3 리메이크의 발견물 · 아이템 · 후원자 · 도시 정보를 게임 데이터(`data/*.json`)에서 자동으로 만드는 위키입니다. [Astro Starlight](https://starlight.astro.build/)로 만들었습니다.

https://kyeongrok.github.io/dh3-wiki/

## 고치기

```sh
npm install
npm run sync      # ../cds/cds-helper 의 exe-tables · asset 에서 최신 데이터를 베껴 온다
npm run dev       # 페이지를 짓고 로컬 서버 (http://localhost:4321/dh3-wiki/)
npm run build     # dist/ 에 사이트를 짓는다
```

`main`에 푸시하면 GitHub Actions가 짓고 GitHub Pages에 올립니다.

- 자동으로 짓는 페이지: `scripts/gen.mjs` (발견물 · 아이템 · 후원자 · 도시)
- 손으로 쓰는 글: `src/content/docs/` 아래 (`index.mdx` 등)
