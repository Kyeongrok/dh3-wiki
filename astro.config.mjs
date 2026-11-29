// @ts-check
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import sidebar from './src/sidebar.json' with { type: 'json' };
import { SITE, BASE } from './site.config.mjs';

export default defineConfig({
	site: SITE,
	base: BASE,
	integrations: [
		starlight({
			title: '대항해시대3 위키',
			defaultLocale: 'root',
			locales: { root: { label: '한국어', lang: 'ko' } },
			// 지은 페이지가 많아 옆 목록은 접어 둔다(gen.mjs 가 짓는다).
			sidebar,
		}),
	],
});
