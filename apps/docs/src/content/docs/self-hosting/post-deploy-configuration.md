---
title: "Configuration after deploy"
description: "Set up email, file storage, video, branding and integrations from the admin panel."
sidebar:
  order: 3
---

After the first admin account exists, most configuration happens in **Settings → School** (admin only). Set [`ENCRYPTION_KEY`](/self-hosting/environment-variables/) first.

## Email (SMTP)

Needed for email verification, password reset, enrollment notifications and certificates sent by email.

Go to **General → Email** and enter host, port, security, username, password and the sender address. The password is encrypted. Press **Send test email** to verify. For Gmail use an app password.

If SMTP is not configured, email verification is skipped for new registrations.

## File storage (S3-compatible)

Needed for uploading images and files in courses. Community has no local filesystem storage.

Go to **General → Storage**: endpoint, region (optional for some providers), bucket, access key ID, secret access key and an optional public URL or CDN. It works with AWS S3, MinIO, Cloudflare R2, DigitalOcean Spaces and similar. Use **Test connection** to check. The bucket needs correct permissions for the keys you supply.

Without storage, uploads fail with "Storage not configured". You can still use image URLs.

## Video hosting

Connect your own Bunny Stream library in **General → Video hosting**: library ID, pull zone hostname, API key and an optional read-only key. Set `API_PUBLIC_URL` so encoding events reach the API. Alternatively, use YouTube, Vimeo or direct mp4 links in video blocks.

### Video without Bunny (mp4 in your storage)

You can host lesson videos in the same S3-compatible bucket as other files, without Bunny. In the lesson editor, under **Additional video sources**, click **Upload mp4 to S3**. The browser uploads the file straight to the bucket in 16 MB parts, so files up to 5 GB work and the API never holds the video. Students watch it with the built-in player, which streams with HTTP range requests.

Two bucket settings are required:

1. **Public read** for objects (or a public URL / CDN in the storage settings), the same as for images.
2. **CORS** that allows `PUT` from your web app's origin and exposes the `ETag` header. Without `ETag` the upload fails with a message about CORS.

```json
[
  {
    "AllowedOrigins": ["https://lms.example.com"],
    "AllowedMethods": ["GET", "HEAD", "PUT"],
    "AllowedHeaders": ["*"],
    "ExposeHeaders": ["ETag"],
    "MaxAgeSeconds": 3600
  }
]
```

Apply it with `aws s3api put-bucket-cors --bucket <bucket> --cors-configuration file://cors.json --endpoint-url <endpoint>` (wrap the array as `{"CORSRules": [...]}`), or in your provider's control panel. It is also worth adding a lifecycle rule that aborts incomplete multipart uploads after 1 to 7 days, so cancelled uploads don't use storage.

For smooth playback before the whole file has loaded, export mp4 with "fast start" (the `moov` atom at the start of the file), for example `ffmpeg -i in.mp4 -c copy -movflags +faststart out.mp4`.

## Branding

**General → Branding**: name, tagline, logo, icon and the public registration toggle. See [branding](/guide/branding-and-settings/).

## Other integrations

Google sign-in, Google Analytics and Yandex Metrika, a chat widget, the Telegram notification bot and the support bot are described in [branding and settings](/guide/branding-and-settings/) and [support chat and Telegram](/guide/support-chat-and-telegram/).

## External SQL databases

For SQL tasks add a database in **Databases**. Create a **read-only** database user for it: students can only run `SELECT`, with query time and row limits, but least privilege is still the right default.
