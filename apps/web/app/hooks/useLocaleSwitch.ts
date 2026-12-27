"use client";

import { useState, useEffect, useCallback } from "react";

type Locale = "en" | "ru";

export function useLocaleSwitch() {
  const [locale, setLocale] = useState<Locale>("en");

  useEffect(() => {
    const localeCookie = document.cookie
      .split("; ")
      .find((row) => row.startsWith("NEXT_LOCALE="))
      ?.split("=")[1];
    if (localeCookie === "ru" || localeCookie === "en") {
      setLocale(localeCookie);
    }
  }, []);

  const changeLocale = useCallback((newLocale: Locale) => {
    setLocale(newLocale);
    document.cookie = `NEXT_LOCALE=${newLocale}; path=/; max-age=${60 * 60 * 24 * 365}; SameSite=Lax`;
    window.location.reload();
  }, []);

  return { locale, changeLocale };
}
