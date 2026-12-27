---
title: "Notifications and announcements"
description: "In-app notifications, Telegram alerts and school-wide announcements."
sidebar:
  order: 11
---

## In-app notifications

The bell in the header lists notifications, shows how many are new and offers **Mark all as read**. Students get a notification when:

- their homework needs rework (*Rework required*), or
- their homework passes (*Homework passed!*, with the score).

## Telegram

Users can also receive homework notifications in Telegram. See [support chat and Telegram](/guide/support-chat-and-telegram/) for setting up the notification bot and connecting accounts. Times in Telegram messages follow the user's **timezone** (**Settings → Account**), then the school timezone, then UTC.

## Email

When SMTP is configured, the platform sends transactional email: email verification, password reset, enrollment notifications and certificates sent by staff.

## Announcements

A school can show a banner to its students on the dashboard. An announcement has a **title**, optional **text**, an optional **button** (label and an absolute `https` URL) and **start and end dates**. It stops appearing after the end date, and each student can dismiss it. Changing the announcement's identifier shows it again to people who dismissed the previous one.

:::note
There is no announcement editor in the school settings yet; announcements are currently configured by the platform operator (for Cloud) or in the school's metadata (for self-hosting).
:::
