---
title: "Invite students"
description: "What to send to students, how they join your school, and how to give them access to a course."
sidebar:
  order: 3
---

Students create their own accounts with your **school ID**. After that they either get your public courses automatically, or you enroll them. There are no personal invitation links and no list import yet.

## Find your school ID

Open **Administration → School Settings → General → Branding**. The field **School ID** holds the value you chose as *School URL* when you created the school, for example `green-academy`.

## Send the invitation

Send your students this text, with your own school ID:

```text
Join our school on Cosmic LMS:
1. Open https://app.cosmiclms.app/register/student
2. Enter the school ID: green-academy
3. Fill in your email and password and press "Create account"
4. Open the link in the confirmation email
```

When the student enters the ID, the page shows the name of your school, so they can check that it is the right one.

:::note
On your [own server](/getting-started/quick-start-self-hosted/) there is one school, so students do not need an ID. Send them the address of your site with `/register` at the end.
:::

## Give access to a course

A new student sees nothing to study until they have access to a course. There are two ways.

**Everyone gets the course.** In **Teaching → Course Editor** edit the course, tick **Public** and save. All current students are enrolled at once, and new students are enrolled when they register.

**You choose who gets it.** The student has to register first, then:

1. Open **Teaching → Student Management**.
2. Tick one or more students.
3. Press **Enroll to courses**, choose the courses and confirm.

The student receives an email about the new course. To take access away, use **Unenroll from courses** in the same place.

An external system, such as your own payment page, can enroll students through the [API](/guide/api-keys/).

## Add a teacher

A teacher joins the same way as a student, and then you change their role:

1. Ask the person to register with your school ID, as described above.
2. Open **Administration → School Settings → Team** and press **Add to Team**.
3. Find the person by name or email, select **Teacher** and confirm.

From then on they sign in with the same password under **As school staff**. For what each role may do, see [roles](/guide/creating-a-school/#roles).

## Limit who can join

**Public Registration** in **School Settings → General** hides the registration button on the sign-in page. It does not block the registration page itself: a person who has your school ID can still create an account. If a course should not be open to everyone, do not mark it **Public** and enroll students yourself.

## If a student cannot join

| What they see | What to do |
|---------------|------------|
| *School not found* | Check the school ID for typos |
| *An account with this email already exists* | They already study at another school on Cosmic Cloud. They should sign in, open the menu under their name and choose **Schools → Join another school**. Public courses are not added in this case, so enroll them yourself |
| No confirmation email | Check spam, then press **Resend verification email** |
| *Courses coming soon* on the dashboard | They have no course yet. Enroll them or make a course **Public** |

There is a [guide for students](/students/student-guide/) that you can share with them.
