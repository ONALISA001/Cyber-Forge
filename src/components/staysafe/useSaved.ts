import { useEffect, useState } from 'react';

/**
 * State that is kept in this browser's localStorage, so progress on the
 * Stay Safe page survives a reload. Nothing is ever sent anywhere: the page
 * works without an account.
 */
export function useSaved<T>(key: string, initial: T): [T, React.Dispatch<React.SetStateAction<T>>] {
  const storageKey = `cyberforge-staysafe-${key}`;
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      return raw ? (JSON.parse(raw) as T) : initial;
    } catch {
      return initial;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(value));
    } catch {
      // Private browsing or a full store: progress just isn't remembered.
    }
  }, [storageKey, value]);
  return [value, setValue];
}
