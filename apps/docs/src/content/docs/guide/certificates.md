---
title: "Certificates"
description: "Issue PDF certificates for completed courses and verify them publicly."
sidebar:
  order: 8
---

Certificates are an optional module: **Settings → School → Modules → Certificates**.

## Settings

| Setting | Meaning |
|---------|---------|
| Minimum progress | Course progress needed before a certificate can be issued. Default **80%** |
| Student self-generation | When on, students generate their own certificate once they reach the minimum progress |
| Certificate logo | Separate logo; the school logo is used if you leave it empty |
| Signature text | Position and name of the signer. Each line is a separate line on the certificate |
| Signature image | Facsimile or handwritten signature, preferably a transparent PNG |

## Issuing

- **By students**: on the **My certificates** page, a student who has reached the minimum progress generates the certificate. Those below it see what is still missing.
- **By staff**: open a student profile, choose **Issue certificate**, select the course and optionally **Issue regardless of progress**. A student gets one certificate per course.
- Staff can **view**, **download**, **send to the student's email** or **delete** a certificate. The PDF must stay under 10 MB.

## Verification

Each certificate has a unique **code** and a public page `/certificates/<code>` that shows the student, course, school and issue date. Anyone can check authenticity there.
