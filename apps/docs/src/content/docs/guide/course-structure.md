---
title: "Courses, sections and lessons"
description: "How the curriculum is structured and how to manage it in the Course Editor."
sidebar:
  order: 2
---

Open **Teaching → Course Editor**. Its hierarchy is:

**Profession → Courses → Sections → Lessons**

When the school has no professions yet, the editor starts with *Create your first profession*.

## Professions

A profession is a direction of study that groups related courses. It has a title, slug, description and icon, an *active* flag and a position. Drag professions to reorder them. A profession also holds the [career path](/guide/career-paths/) and the [glossary](/guide/glossary/); the editor has tabs for **Linear Editor**, **Profession Map** and **Glossary**.

## Courses

| Field | Notes |
|-------|-------|
| Title, description | The description (one or two sentences) appears on the course card in the catalog |
| Slug | URL identifier: Latin letters, digits and hyphens |
| Cover | Course image |
| Position | Display order in lists |
| Active | Inactive courses cannot be used for new enrollments |
| **Public** | Public courses are available to every student of the school. Turning it on gives all existing students access and new students get access automatically |
| Landing / purchase URL | An external page. Not-enrolled students see a **Learn more** button instead of *Not enrolled* |
| Pricing | Price, currency and payment buttons. Only works where [payments are enabled](/guide/plans-and-billing/) |

## Sections and lessons

A course contains **sections**, and sections contain **lessons**. Both can be reordered by drag and drop and both have an active flag.

Every lesson has a **type**:

- **Lesson**: ordinary learning material
- **Assignment**: a lesson that centres on a task

Lessons also have a title, slug, optional video URL and duration in minutes (the **Calculate** button fills it in from the video), and an ordered list of [content blocks](/guide/content-blocks/). **Preview** shows the lesson as a student sees it.

## Deleting

Deleting a profession, course or section also deletes everything inside it. The editor lists what will go (courses, sections, lessons) and asks you to confirm. This cannot be undone.

## Lesson relationships

Lessons can be linked to each other for the student view as *main path*, *deep dive* and *bonus*. These links come from the [career path](/guide/career-paths/) editor. A student sees them under **Related lessons** (previous and next) in a lesson.
