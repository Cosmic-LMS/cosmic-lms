// @ts-check
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import starlightLinksValidator from 'starlight-links-validator';

// Static output: `astro build` writes plain HTML/CSS/JS (plus the Pagefind
// search index) to ./dist, served by Caddy (see DEPLOY.md).
export default defineConfig({
  site: 'https://docs.cosmiclms.app',
  output: 'static',
  trailingSlash: 'always',
  // The MDX integration takes this value from here. Without it, tables on .mdx
  // pages come out as plain text with vertical bars.
  markdown: { gfm: true },
  integrations: [
    starlight({
      title: 'Cosmic LMS',
      description:
        'Documentation for Cosmic LMS: cloud and self-hosted learning platform for online schools.',
      favicon: '/favicon.svg',
      defaultLocale: 'root',
      locales: {
        root: { label: 'English', lang: 'en' },
        ru: { label: 'Русский', lang: 'ru' },
      },
      social: [
        { icon: 'github', label: 'GitHub', href: 'https://github.com/Cosmic-LMS/cosmic-lms' },
      ],
      editLink: {
        baseUrl: 'https://github.com/Cosmic-LMS/cosmic-lms/edit/main/apps/docs/',
      },
      plugins: [
        // Fails the build on broken internal links and anchors. The OpenAPI
        // file and the Swagger UI page live in public/ and are not pages.
        starlightLinksValidator({
          errorOnRelativeLinks: false,
          errorOnLocalLinks: false,
          exclude: ['/openapi.json', '/api-reference/'],
        }),
      ],
      lastUpdated: false,
      customCss: ['./src/styles/custom.css', './src/styles/media.css'],
      sidebar: [
        {
          label: 'Getting started',
          translations: { ru: 'Начало работы' },
          items: [{ autogenerate: { directory: 'getting-started' } }],
        },
        {
          label: 'Teacher & school owner guide',
          translations: { ru: 'Для владельцев школ и преподавателей' },
          items: [{ autogenerate: { directory: 'guide' } }],
        },
        {
          label: 'For students',
          translations: { ru: 'Для студентов' },
          items: [{ autogenerate: { directory: 'students' } }],
        },
        {
          label: 'Self-hosting',
          translations: { ru: 'Самостоятельный хостинг' },
          items: [{ autogenerate: { directory: 'self-hosting' } }],
        },
        {
          label: 'Developers',
          translations: { ru: 'Разработчикам' },
          items: [{ autogenerate: { directory: 'developers' } }],
        },
        {
          label: 'Legal & security',
          translations: { ru: 'Лицензия и безопасность' },
          items: [{ autogenerate: { directory: 'legal' } }],
        },
      ],
    }),
  ],
});
