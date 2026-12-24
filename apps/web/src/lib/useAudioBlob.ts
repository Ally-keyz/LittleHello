import { useEffect, useRef, useState } from "react";

export interface AudioBlobState {
  blob: Blob | null;
  loading: boolean;
}

/**
 * Loads an audio blob for a key (gift or reply) using the supplied loader.
 * The loader identity may change between renders without restarting the load.
 */
export function useAudioBlob(
  key: string | null,
  load: (key: string) => Promise<Blob | null>,
): AudioBlobState {
  const loadRef = useRef(load);
  loadRef.current = load;
  const [state, setState] = useState<AudioBlobState>({
    blob: null,
    loading: key !== null,
  });

  useEffect(() => {
    let cancelled = false;
    if (key === null) {
      setState({ blob: null, loading: false });
      return;
    }
    setState({ blob: null, loading: true });
    loadRef
      .current(key)
      .then((blob) => {
        if (!cancelled) {
          setState({ blob, loading: false });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setState({ blob: null, loading: false });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [key]);

  return state;
}
