---
title: "What is Cosmic LMS"
description: "An overview of Cosmic LMS, who it is for and what it can do."
sidebar:
  order: 1
---

**Cosmic LMS** is an open-core learning management system for online education. A school owner organises learning material into a curriculum, enrolls students, reviews their homework and tracks their progress. Students follow lessons, take tests, submit work and collect certificates.

The product comes in two editions that share the same core:

- **Cosmic Cloud** is the hosted service at [app.cosmiclms.app](https://app.cosmiclms.app). Nothing to install.
- **Community Edition** is the open-source core that you can run on your own server under the [GNU AGPL v3.0](/legal/license/).

## How content is organised

```text
School
└── Profession (a learning track that groups related courses)
    └── Course
        └── Section
            └── Lesson
                └── Content blocks (text, video, tests, tasks, ...)
```

A *profession* is the top-level direction of study. It also owns the [career path](/guide/career-paths/) map and the [glossary](/guide/glossary/).

## Main features

| Area | What you get |
|------|--------------|
| Curriculum | Professions, courses, sections and lessons with a block-based lesson editor and reusable shared blocks |
| Content | 9 block types: text, image, video, code, test, task, button, modal and custom HTML (plus SQL tasks, a variant of the task block). See [content blocks](/guide/content-blocks/) |
| Assessment | Four test types (multiple choice, ordering, matching, fill in the blanks), homework projects with a grading rubric, review workflow with rework and attempts |
| People | Roles (admin, teacher, student), student management, enrollments, per-course reviewer access |
| Progress | Lesson progress, school analytics, student segments, the "Drive" engagement streak |
| Recognition | PDF certificates with public verification by code |
| Navigation | Career path graph per profession, glossary with in-lesson term tooltips |
| Communication | Telegram notification bot, support chat (site, Telegram, VK), lesson reactions, section and course feedback |
| Customisation | School name, tagline, logo and icon, light and dark themes, Google sign-in, chat widget, analytics counters |
| Integration | REST API with OpenAPI documentation and school API keys |

The interface is available in **English** and **Russian**.

## Where to go next

- Start in Cloud: [Create a school and publish your first lesson](/getting-started/quick-start-cloud/)
- Want to host it yourself: [Quick start, self-hosted](/getting-started/quick-start-self-hosted/)
- Not sure which one: [Cloud vs Community](/getting-started/cloud-vs-community/)
