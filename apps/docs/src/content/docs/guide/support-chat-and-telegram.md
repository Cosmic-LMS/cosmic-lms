---
title: "Support chat and Telegram"
description: "Notification bot, support bot and chat widget."
sidebar:
  order: 12
---

School-level integrations are in **Settings → School → General** (admins only). Bot tokens are stored encrypted, so a Community installation needs [`ENCRYPTION_KEY`](/self-hosting/environment-variables/).

## Notification bot

Sends reviewers new homework to review and sends students the review results.

1. In Telegram open `@BotFather` and create a bot with `/newbot`.
2. Paste the token into **Notification Bot** and save.
3. Each user then opens their own **Settings** page (account), finds the **Telegram** card, clicks **Connect Telegram**, presses *Start* in the bot and returns to **Check connection**. If the button does not work, send the shown text to the bot manually.

Removing the bot configuration disconnects all reviewers.

## Support bot and student chat

Gives students a way to ask for help, and lets staff answer from Telegram.

1. Create a **separate** bot in `@BotFather` (not the notification bot) and paste its token into **Support Bot**.
2. Set **where requests arrive**: the Telegram ID of the chat the bot forwards messages to. For a personal chat press `/start` in the support bot first. On save the bot sends a test message. Without a chat, the chat button on the site is hidden.
3. Students use the support tab in the in-app help widget, or Telegram when their account is linked. Requests from the site, Telegram and VK all arrive in your support chat, and you reply from there.

Details:

- Students can attach an image only (JPG, PNG, WEBP or GIF up to 10 MB).
- Attachments are kept for **30 days** by default; see `SUPPORT_MEDIA_RETENTION_DAYS`.
- A VK community channel can be connected as well.
- Replies and edits you make in Telegram are delivered to the student.

## Chat widget

To use a third-party live-chat service (Jivo, Tawk.to, Crisp and so on) paste its full embed code into **Chat widget**.

## Telegram behind a firewall

If your network blocks `api.telegram.org`, route calls through a relay with `TELEGRAM_API_URL` and `TELEGRAM_RELAY_KEY`, and set `TELEGRAM_WEBHOOK_BASE_URL` if Telegram cannot reach your API directly. See [environment variables](/self-hosting/environment-variables/).
