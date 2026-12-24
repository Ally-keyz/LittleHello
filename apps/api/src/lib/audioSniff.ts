/**
 * Lightweight audio container sniffing from magic bytes. It is not a full
 * decoder or malware scanner, but it stops non-audio files from being stored
 * just by claiming an audio/* MIME type.
 */
export function sniffAudioMime(bytes: Uint8Array): string | null {
  if (bytes.length < 4) {
    return null;
  }
  const ascii = (start: number, length: number): string =>
    String.fromCharCode(...bytes.subarray(start, start + length));

  // WAV: RIFF....WAVE
  if (bytes.length >= 12 && ascii(0, 4) === "RIFF" && ascii(8, 4) === "WAVE") {
    return "audio/wav";
  }
  // AIFF: FORM....AIFF / AIFC
  if (bytes.length >= 12 && ascii(0, 4) === "FORM" && (ascii(8, 4) === "AIFF" || ascii(8, 4) === "AIFC")) {
    return "audio/aiff";
  }
  // FLAC: fLaC
  if (ascii(0, 4) === "fLaC") {
    return "audio/flac";
  }
  // Ogg: OggS
  if (ascii(0, 4) === "OggS") {
    return "audio/ogg";
  }
  // WebM / Matroska: EBML header
  if (bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) {
    return "audio/webm";
  }
  // ISO base media (M4A/MP4/AAC in MP4): ....ftyp
  if (bytes.length >= 12 && ascii(4, 4) === "ftyp") {
    return "audio/mp4";
  }
  // MP3: ID3 tag or MPEG audio frame sync (0xFFE0 mask, layer bits non-zero)
  if (ascii(0, 3) === "ID3") {
    return "audio/mpeg";
  }
  if (bytes[0] === 0xff && (bytes[1]! & 0xe0) === 0xe0 && (bytes[1]! & 0x06) !== 0x00) {
    return "audio/mpeg";
  }
  // ADTS AAC: 0xFFF1 / 0xFFF9 sync word
  if (bytes[0] === 0xff && (bytes[1]! === 0xf1 || bytes[1]! === 0xf9)) {
    return "audio/aac";
  }
  return null;
}

export function looksLikeAudio(bytes: Uint8Array): boolean {
  return sniffAudioMime(bytes) !== null;
}
