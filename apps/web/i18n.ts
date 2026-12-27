import { getRequestConfig } from "next-intl/server";
import { cookies, headers } from "next/headers";
import { resolveLocale } from "./constants/locales";

type Messages = Record<string, unknown>;

function deepMerge(base: Messages, override: Messages): Messages {
  const result = { ...base };
  for (const key of Object.keys(override)) {
    if (
      typeof override[key] === "object" &&
      override[key] !== null &&
      !Array.isArray(override[key]) &&
      typeof base[key] === "object" &&
      base[key] !== null &&
      !Array.isArray(base[key])
    ) {
      result[key] = deepMerge(base[key] as Messages, override[key] as Messages);
    } else {
      result[key] = override[key];
    }
  }
  return result;
}

async function loadMessagesForLocale(locale: string) {
  const [
    common,
    auth,
    dashboard,
    library,
    profile,
    navigation,
    editor,
    lesson,
    settings,
    assignments,
    career,
    enrollments,
    notifications,
    students,
    analytics,
    errors,
    onboarding,
    certificates,
    setup,
    momentum,
    feedback,
    glossary,
    tutor,
    projects,
  ] = await Promise.all([
    import(`./messages/${locale}/common.json`),
    import(`./messages/${locale}/auth.json`),
    import(`./messages/${locale}/dashboard.json`),
    import(`./messages/${locale}/library.json`),
    import(`./messages/${locale}/profile.json`),
    import(`./messages/${locale}/navigation.json`),
    import(`./messages/${locale}/editor.json`),
    import(`./messages/${locale}/lesson.json`),
    import(`./messages/${locale}/settings.json`),
    import(`./messages/${locale}/assignments.json`),
    import(`./messages/${locale}/career.json`),
    import(`./messages/${locale}/enrollments.json`),
    import(`./messages/${locale}/notifications.json`),
    import(`./messages/${locale}/students.json`),
    import(`./messages/${locale}/analytics.json`),
    import(`./messages/${locale}/errors.json`),
    import(`./messages/${locale}/onboarding.json`),
    import(`./messages/${locale}/certificates.json`),
    import(`./messages/${locale}/setup.json`),
    import(`./messages/${locale}/momentum.json`),
    import(`./messages/${locale}/feedback.json`),
    import(`./messages/${locale}/glossary.json`),
    import(`./messages/${locale}/tutor.json`),
    import(`./messages/${locale}/projects.json`),
  ]);

  return {
    common: common.default,
    auth: auth.default,
    dashboard: dashboard.default,
    library: library.default,
    profile: profile.default,
    navigation: navigation.default,
    editor: editor.default,
    lesson: lesson.default,
    settings: settings.default,
    assignments: assignments.default,
    career: career.default,
    enrollments: enrollments.default,
    notifications: notifications.default,
    students: students.default,
    analytics: analytics.default,
    errors: errors.default,
    onboarding: onboarding.default,
    certificates: certificates.default,
    setup: setup.default,
    momentum: momentum.default,
    feedback: feedback.default,
    glossary: glossary.default,
    projects: projects.default,
    ...(tutor.default as Messages),
  };
}

// Cache compiled messages per locale (survives across requests in the same process)
const messagesCache = new Map<string, Messages>();

async function loadMessages(locale: string) {
  const cached = messagesCache.get(locale);
  if (cached) return cached;

  // Always load English as base for fallback
  const enMessages = await loadMessagesForLocale("en");

  // If locale is English, just return English messages
  let messages: Messages =
    locale === "en"
      ? enMessages
      : deepMerge(enMessages, await loadMessagesForLocale(locale));

  // Load cloud edition translations if available
  if (process.env.NEXT_PUBLIC_CLOUD_EDITION === "true") {
    try {
      // Always load English cloud translations as fallback
      const enCloudMessages = await import(
        `@cloud/messages/en/cloud-settings.json`
      );

      let cloudSettings: Messages = enCloudMessages.default;

      // Load locale-specific cloud translations and merge with English
      if (locale !== "en") {
        try {
          const localeCloudMessages = await import(
            `@cloud/messages/${locale}/cloud-settings.json`
          );
          cloudSettings = deepMerge(
            enCloudMessages.default as Messages,
            localeCloudMessages.default as Messages
          );
        } catch {
          // Locale-specific cloud translations not available, use English
        }
      }

      // Deep merge cloud settings into messages
      messages = deepMerge(messages, { settings: cloudSettings } as Messages);
    } catch {
      // Cloud translations not available - running in community mode
      console.warn(`Cloud translations not found for locale: ${locale}`);
      console.warn("Cloud submodule may not be initialized properly");
      // Continue with base translations
    }

    // Load cloud billing translations
    try {
      const enBillingMessages = await import(
        `@cloud/messages/en/billing.json`
      );

      let billingMessages: Messages = enBillingMessages.default;

      if (locale !== "en") {
        try {
          const localeBillingMessages = await import(
            `@cloud/messages/${locale}/billing.json`
          );
          billingMessages = deepMerge(
            enBillingMessages.default as Messages,
            localeBillingMessages.default as Messages
          );
        } catch {
          // Locale-specific billing translations not available, use English
        }
      }

      messages = deepMerge(messages, billingMessages as Messages);
    } catch {
      // Billing translations not available
    }
  }

  // Load plugin translations (AI module)
  // NOTE: Import paths must be literal strings for Turbopack static analysis.
  // Do NOT use helper functions that construct paths from variables.
  try {
    const enAiMessages = await import(`@ai/messages/en/assignments.json`);
    let aiAssignments: Messages = enAiMessages.default;
    if (locale !== "en") {
      try {
        const localeAiMessages = await import(`@ai/messages/${locale}/assignments.json`);
        aiAssignments = deepMerge(enAiMessages.default as Messages, localeAiMessages.default as Messages);
      } catch {}
    }
    messages = deepMerge(messages, { assignments: aiAssignments } as Messages);
  } catch {}

  try {
    const enTutorMessages = await import(`@ai/messages/en/tutor.json`);
    let tutorMessages: Messages = enTutorMessages.default;
    if (locale !== "en") {
      try {
        const localeTutorMessages = await import(`@ai/messages/${locale}/tutor.json`);
        tutorMessages = deepMerge(enTutorMessages.default as Messages, localeTutorMessages.default as Messages);
      } catch {}
    }
    messages = deepMerge(messages, tutorMessages as Messages);
  } catch {}

  try {
    const enProjectsMessages = await import(`@ai/messages/en/projects.json`);
    let projectsMessages: Messages = enProjectsMessages.default;
    if (locale !== "en") {
      try {
        const localeProjectsMessages = await import(`@ai/messages/${locale}/projects.json`);
        projectsMessages = deepMerge(enProjectsMessages.default as Messages, localeProjectsMessages.default as Messages);
      } catch {}
    }
    messages = deepMerge(messages, { projects: projectsMessages } as Messages);
  } catch {}

  // Load plugin translations (Payments module)
  try {
    const enPaymentsMessages = await import(`@payments/messages/en/payments.json`);
    let paymentsMessages: Messages = enPaymentsMessages.default;
    if (locale !== "en") {
      try {
        const localePaymentsMessages = await import(`@payments/messages/${locale}/payments.json`);
        paymentsMessages = deepMerge(enPaymentsMessages.default as Messages, localePaymentsMessages.default as Messages);
      } catch {}
    }
    messages = deepMerge(messages, { payments: paymentsMessages } as Messages);
  } catch {}

  try {
    const enInternal = await import(`@internal/messages/en/index.json`);
    let internalMessages: Messages = enInternal.default as Messages;
    if (locale !== "en") {
      try {
        const localeInternal = await import(`@internal/messages/${locale}/index.json`);
        internalMessages = deepMerge(enInternal.default as Messages, localeInternal.default as Messages);
      } catch {}
    }
    messages = deepMerge(messages, internalMessages);
  } catch {}

  messagesCache.set(locale, messages);
  return messages;
}

export default getRequestConfig(async () => {
  const [cookieStore, headerStore] = await Promise.all([cookies(), headers()]);
  const localeCookie = cookieStore.get("NEXT_LOCALE")?.value;

  // The middleware sets NEXT_LOCALE on the response, so it is not readable on
  // the request that created it — the first visit (e.g. a link from an email)
  // has to fall back to Accept-Language, or it would render in English.
  const validLocale = resolveLocale(
    localeCookie,
    headerStore.get("accept-language")
  );

  return {
    locale: validLocale as string,
    messages: await loadMessages(validLocale),
  };
});
