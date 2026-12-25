let sampleVoicePromise: Promise<Blob> | null = null;

/**
 * Loads the bundled real sample voice clip (a 5 s recording) used only by the
 * built-in demo gift, the demo management page and the landing "Hear a sample"
 * player. Real gifts never use this: they always play the sender's recording.
 */
export function loadSampleVoice(): Promise<Blob> {
  if (!sampleVoicePromise) {
    sampleVoicePromise = fetch("/sample-voice.mp3")
      .then((response) => {
        if (!response.ok) {
          throw new Error("Could not load the sample voice.");
        }
        return response.blob();
      })
      .catch((error: unknown) => {
        sampleVoicePromise = null;
        throw error;
      });
  }
  return sampleVoicePromise;
}
