import { useEffect, useState } from "react";
import { getOwnerSettings, DEFAULT_STORE_SETTINGS } from "../services/settingsService.js";

let cachedSettings = null;
let pendingPromise = null;

export function useStoreSettings() {
  const [settings, setSettings] = useState(cachedSettings || DEFAULT_STORE_SETTINGS);

  useEffect(() => {
    let isMounted = true;
    if (cachedSettings) {
      setSettings(cachedSettings);
      return;
    }

    if (!pendingPromise) {
      pendingPromise = getOwnerSettings()
        .then((data) => {
          cachedSettings = data;
          return data;
        })
        .catch(() => DEFAULT_STORE_SETTINGS)
        .finally(() => {
          pendingPromise = null;
        });
    }

    pendingPromise.then((data) => {
      if (isMounted && data) {
        setSettings(data);
      }
    });

    return () => {
      isMounted = false;
    };
  }, []);

  return settings;
}

export function invalidateStoreSettingsCache() {
  cachedSettings = null;
}
