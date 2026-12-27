---
title: "Students and enrollments"
description: "How students join, how to enroll them and what the student profile shows."
sidebar:
  order: 6
---

## How students join

- **Self-registration**: the student chooses *Join as new Student* on the registration page and enters your **school ID**. If the school exists, the page confirms it and continues. If **Public Registration** is turned off in **School Settings → General**, the registration button is hidden on the sign-in page. The registration page itself stays open to anyone who knows the school ID.
- **Email verification** is always required in Cloud. In Community it is requested when email is configured. If no SMTP is set up in a Community installation, verification is skipped.
- Students can also sign in with Google when you enable it (see [branding and settings](/guide/branding-and-settings/#sign-in-with-google)).

## Access to courses

A student sees a course when:

- they are **enrolled**, or
- the course is marked **Public**.

Other students see the course in the library as *Not enrolled*, or with a **Learn more** / **Buy** button when you set a landing URL or pricing.

## Enrolling

Open **Teaching → Student Management**, tick one or more students and use **Enroll to courses** or **Unenroll from courses**. Courses a student already has are skipped. The student receives an email about the new course.

To give a course to the whole school, mark it **Public** in the Course Editor instead. See [Invite students](/getting-started/invite-students/) for the full path from invitation to access.

Enrollment statuses are *active*, *completed* and *canceled*. Enrolling a student whose enrollment was canceled reactivates it.

## Student Management

The list is searchable by name or email and shows status, number of courses, completed courses and last activity. Open a profile to see:

- **Stats**: total and active enrollments, completed courses and lessons, average progress, member since
- **Enrollments** with progress per course and an *Unenroll* action
- **Recent activity** (lessons completed or opened)
- **Homework** with status, attempts, reviewer and score
- **Certificates**: issue, view, download, email or delete (see [certificates](/guide/certificates/))

## Automating enrollment

External systems (for example a payment site) can enroll and unenroll students through the [API with a school API key](/guide/api-keys/).
