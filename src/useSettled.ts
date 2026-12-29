import { useEffect, useState } from 'react';

/** The value once it has stopped changing for a moment, so that what is typed is not asked for letter by letter. */
export function useSettled<T>(value: T, millis = 300): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), millis);
    return () => clearTimeout(timer);
  }, [value, millis]);
  return settled;
}
