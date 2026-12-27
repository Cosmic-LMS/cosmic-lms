---
title: "Content blocks"
description: "All lesson block types and how each behaves for students."
sidebar:
  order: 3
---

A lesson is an ordered list of **content blocks**. In the lesson editor click **Add block** and choose a type. Blocks are grouped in the picker:

| Category | Blocks |
|----------|--------|
| Content | Text, Image, Video, Code, Custom HTML |
| Assessment | Test, Task, SQL Task |
| Interactive | Button, Modal Window |

The platform stores nine block types: `text`, `image`, `video`, `code`, `test`, `task`, `button`, `modal`, `html`. The **SQL Task** is a variant of the task type.

## Text

A rich-text editor with bold, italic, underline, bulleted and numbered lists and links (optionally opening in a new tab). Markdown is supported. You can mark a word as a [glossary term](/guide/glossary/), which gives students a tooltip with a link to the full article.

## Image

Upload a file (drag and drop or click) or paste a URL, and add an *alt text* for accessibility. Uploading needs [S3-compatible storage](/self-hosting/post-deploy-configuration/#file-storage-s3-compatible), otherwise only URLs are possible.

## Video

- **Upload** a video file (MP4, MOV, WebM, MKV up to 10 GB) to the school's video hosting. Encoding happens in the background, so you can leave the page.
- **Paste a link**: YouTube, Vimeo or a direct `.mp4` / `.m3u8` URL.
- Optional poster image, caption and **subtitles** (`.vtt` or `.srt`, up to 1 MB, as a file or URL).
- **Additional sources**: backup mirrors (an mp4 in S3 or an external URL) with the option to make one primary.

Video hosting is built in for Cloud. In Community, connect your own Bunny Stream library in **Settings → School → Video hosting**.

## Code

A snippet with a language selector and syntax highlighting.

## Custom HTML

Paste HTML for styled content such as call-to-action cards or banners. **Scripts are stripped** for security.

## Test

Interactive questions with four formats. See [tests and quizzes](/guide/tests-and-quizzes/).

## Task

Links the lesson to a homework **project** of the same course. Students submit their work right from the lesson and see the review status. The project must exist first (see [homework and review](/guide/homework-and-review/)); if the course has no projects, the editor tells you to create one under **Settings → School → Projects**.

## SQL Task

A hands-on SQL exercise. You provide a task description, choose an **external database** (see below) and optionally an **expected query**. The student writes a query, can **Run** it to see the result or **Check** it for validation. Students can only run `SELECT` statements, with time and row limits, and database passwords are stored encrypted. Inside a modal block, later blocks stay hidden until the SQL task is solved.

Databases are managed in **Settings → School → Databases** (the tab appears when SQL tasks are enabled): connection details (or a pasted connection URL), SSL mode, query limits (maximum time and rows), optional schema documentation (PNG image or PDF), and a **Test connection** button.

## Button

Hides everything below it until the student clicks. Use it to reveal material step by step. The default label is "Continue".

## Modal window

A button that opens a window with its own nested blocks. Display it as a **popup window** or as a **spoiler** (expand in place).

## Shared blocks

Any block can be made **shared**: give it a name and reuse it across lessons. Linked copies show the source content. You can edit the source, **detach** a copy (it becomes local) or **unshare** the block (every linked copy keeps the current content). Use **Import shared block** to insert one.

## Enabling and disabling block types

Admins choose which block types appear in the editor under **Settings → School → Modules → Content blocks**: Code, Tests / Quizzes, Tasks, Modals, SQL Tasks and Custom HTML, plus each test type. Disabling a block hides it in the editor but existing lessons keep rendering it. The editor warns you how many times it is used.
