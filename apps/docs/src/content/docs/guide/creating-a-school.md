---
title: "Creating a school"
description: "Create your school, understand roles and prepare the first course."
sidebar:
  order: 1
---

A **school** is your workspace: its own branding, curriculum, staff and students.

## Cloud

In [Cosmic Cloud](https://app.cosmiclms.app), choose **Get Started → Create a School** and fill in the school name, the **school URL** and your account details. The school URL is the *school ID*: 3 to 50 lowercase Latin letters, digits and hyphens, starting with a letter. It must be unique. Students use it to join your school. For every step up to the first lesson see [Create a school and publish your first lesson](/getting-started/quick-start-cloud/).

## Community Edition

A Community installation hosts exactly one school. The first visit opens the setup screen:

| Setup status | Meaning |
|--------------|---------|
| Database connection error | Check `DATABASE_URL` |
| Database not initialised | Click **Prepare database** to create the tables |
| School not created | Enter the **school name** and optional **tagline**, then **Initialize school** |
| Ready for registration | Register the first administrator |
| System ready | Everything is configured |

The first staff account you register becomes the **admin**. See [Docker deployment](/self-hosting/docker/) for the server side.

## Roles

| Role | What the role can do |
|------|----------------------|
| **Admin** | Full access to every setting and to management features |
| **Teacher** | Reviews assignments and manages students |
| **Student** | Takes courses, submits homework, collects certificates |

Roles are assigned in **Settings → School → Team**. See [branding and settings](/guide/branding-and-settings/#team-and-roles).

## The Getting started checklist

New schools see a checklist on the dashboard. You can collapse it at any time and dismiss it once all five tasks are done:

1. Set up branding (school name and logo)
2. Create a profession
3. Create a course
4. Add a lesson
5. Invite students (share the school ID)

## Where things live

The sidebar groups features by purpose:

- **Learning**: Dashboard, Explore Library, Profile & Stats, Career Path, Glossary, Homework
- **Teaching**: Course Editor, Review Assignments, Student Management, Feedback
- **Administration**: School Analytics, School Settings, and, in Cloud, Billing & Usage

What you see depends on your role: *Teaching* is for teachers and admins, *Administration* for admins. Next: [course structure](/guide/course-structure/).
