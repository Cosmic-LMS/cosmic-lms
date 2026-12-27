---
title: "Branding and school settings"
description: "Logo, name, themes, team roles, sign-in, storage, email and other school-level settings."
sidebar:
  order: 14
---

**Administration → School Settings** has tabs: **General**, **Modules**, **Projects**, **Databases** (when SQL tasks are on), **Team**, and in Cloud also **Accept Payments** and **AI**.

## Branding

In **General → Branding**:

| Setting | Notes |
|---------|-------|
| School icon | Shown in the sidebar and as the favicon. 64×64 px recommended. PNG, JPG, WebP or SVG |
| School name | Shown in the sidebar and header |
| Tagline | Short line under the name |
| School logo | An image with the school name, instead of text. Transparent background, 32 to 64 px high, PNG or SVG |
| Logo for the light theme | Optional dark-letter version shown instead of the main logo in the light theme |
| School ID | Unique identifier students use to register (lowercase letters, digits, hyphens) |
| School timezone | Default for users without their own timezone. UTC if empty |
| Public registration | Show the registration button on the sign-in page. When off only existing users can sign in |

**Reset to default** restores the original name and tagline.

## Themes

The interface has a **dark** and a **light** theme, and a *system* option that follows the device. Each user chooses in their menu or with the theme button on the sign-in pages. The language (English or Russian) is chosen from the language switcher, otherwise from the browser.

## Team and roles

**Team** lists staff with roles, status and last sign-in. Use **Add to team** to find an existing student and assign roles, **Manage roles** to change them, **Deactivate** or **Delete**. Roles are Admin, Teacher and Student (see [roles](/guide/creating-a-school/#roles)). **Review courses** restricts which courses a teacher reviews.

## Modules

**Modules** switch optional features: **Homework**, **Certificates**, **Gamification** (Drive) and which [content block types](/guide/content-blocks/#enabling-and-disabling-block-types) and test types are available. Basic features (courses, lessons, progress) are always on. Changes apply immediately for everyone.

## Sign in with Google

In **General → Authentication** paste a Google OAuth **Client ID** and **Client Secret** (create them in Google Cloud Console under *APIs & Services → Credentials*) and enable the option. The page shows the **Redirect URI** to add to your OAuth client. The sign-in page then offers *Sign in with Google*.

## Email

Cloud sends email for you. In Community, enter your SMTP host, port, security, username, password and sender address and press **Send test email**. For Gmail use an app password. See [configuration after deploy](/self-hosting/post-deploy-configuration/).

## File storage and video

Cloud manages both. In Community: **Storage** takes any S3-compatible service (endpoint, region, bucket, keys, optional public URL or CDN) and **Video hosting** takes a Bunny Stream library (library ID, pull zone, API key, and an optional read-only key used to verify encoding notifications).

## Analytics and chat widget

- **Analytics**: a Google Analytics ID (starts with `G-`) and/or a Yandex Metrika counter number.
- **Chat widget**: the embed code of a live-chat service.

## Account settings

Every user has **Settings** for avatar, name, timezone, password (change it, or set one if you signed up with Google) and the personal Telegram connection. To change an email address, contact support with the old and new address.
