---
title: "Projects, assignments and review"
description: "Set up homework projects with a grading rubric and run the review workflow."
sidebar:
  order: 5
---

Homework is built from **projects** (what to do and how it is graded) and **assignments** (a student's submission of a project).

:::note
Homework is a module. Admins enable it in **Settings → School → Modules → Homework**. Without it students cannot submit work.
:::

## Creating a project

Go to **Settings → School → Projects → Create project**.

| Field | Meaning |
|-------|---------|
| Course | The course the project belongs to |
| Title, description | What students see |
| **Pass threshold** | Minimum score (0 to 100) that counts as a pass. Default **70** |
| Position | Order among the course projects |
| Status | Active or inactive |
| **Grading criteria** | A rubric made of categories, each with criteria |

Each criterion has the *text for the reviewer*, a *success message* and a *fail message* for the student. A project allows up to **3 attempts** by default. Staff can grant extra attempts for a specific assignment.

To let students submit from a lesson, add a **Task** block to the lesson and pick the project. See [content blocks](/guide/content-blocks/#task).

## What students do

Students submit from the lesson's task block or via **Homework → Submit work**: choose the course and project and paste a **link to the work** (Google Docs, GitHub and so on). Make sure the link is shared with the reviewers. Until a reviewer picks the work up, the student can edit the submission without spending an attempt.

## Statuses

| Status | Meaning |
|--------|---------|
| Waiting for review | Submitted, nobody has started |
| On review | A reviewer took it into work |
| Rework | Score below the threshold and attempts remain. The student can submit again |
| Passed | Score reached the threshold |
| Failed | The last allowed attempt is still below the threshold |

An additional *pre-checked* state exists for the AI pre-check available in Cloud (see [Cloud vs Community](/getting-started/cloud-vs-community/)).

## Reviewing

Open **Teaching → Review Assignments**. Filter by status and course, then open a work:

1. **Take to work** to claim it.
2. Mark each criterion as **Completed**, **Not completed** or **Blocked** (the reviewer could not access the work).
3. Set the **final grade** (score) and write a comment for the student.
4. Click **Pass work** or **Send to rework**. The result is decided by the score against the pass threshold, and the last allowed attempt below the threshold becomes *Failed*.

Useful details:

- **Save draft** keeps an unsent review. Each reviewer has their own draft per work.
- After a work is passed, the student may submit an improved version. The higher score is kept.
- **Amend review** lets a reviewer add to a sent review without consuming a student's attempt.
- The student sees the criteria results and your comment, and each attempt is kept in the **attempts history**.
- When you open another student's work as a teacher, student actions are hidden and you can switch **View as student**.

## Who can review

Admins and teachers can review. To limit a teacher to certain courses, open **Settings → School → Team → Review courses** for that person and pick the courses. With nothing selected they can review all courses.

## Notifications

Reviewers can receive new works in Telegram and students get the result there and in the in-app notifications. See [notifications](/guide/notifications-and-announcements/) and [Telegram](/guide/support-chat-and-telegram/).
