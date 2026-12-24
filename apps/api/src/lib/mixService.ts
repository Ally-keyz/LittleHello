import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { findMelody, type MelodyDescriptor } from "@littlehello/shared";
import type { FastifyBaseLogger } from "fastify";
import type { ExternalMelodyDoc } from "../db/mongo.js";
import { sniffAudioMime } from "./audioSniff.js";
import { synthesizePlaceholderMelody } from "./placeholderMelodyAudio.js";

/** Melody-only lead-in before the voice enters (matches the browser engine). */
export const FINAL_MIX_PRELUDE_SECONDS = 1.2;
const TAIL_SECONDS = 0.35;
const MAX_MELODY_BYTES = 8 * 1024 * 1024;
const MAX_VOICE_SECONDS = 75;
const FFMPEG_TIMEOUT_MS = 45_000;

export interface FinalMixInput {
  voiceBytes: Buffer;
  voiceMimeType: string;
  voiceDurationMs: number | null;
  musicVolume: number;
  voiceVolume: number;
  melodySlug: string;
  melodyExternal: ExternalMelodyDoc | null;
}

export interface FinalMixServiceOptions {
  ffmpegPath: string;
  ffprobePath: string;
  logger: Pick<FastifyBaseLogger, "warn" | "info">;
  fetchImpl?: typeof fetch;
  /** Test seam: skip the production host allowlist. Never set in production. */
  allowAnyMelodyHost?: boolean;
}

interface ProcessResult {
  stdout: string;
  stderr: string;
}

function extensionForMime(mimeType: string): string {
  const base = mimeType.split(";")[0]?.trim().toLowerCase() ?? "";
  switch (base) {
    case "audio/wav":
    case "audio/x-wav":
      return "wav";
    case "audio/webm":
      return "webm";
    case "audio/mp4":
    case "audio/m4a":
    case "audio/x-m4a":
      return "m4a";
    case "audio/mpeg":
    case "audio/mp3":
      return "mp3";
    case "audio/ogg":
      return "ogg";
    case "audio/flac":
      return "flac";
    case "audio/aac":
      return "aac";
    case "audio/aiff":
    case "audio/x-aiff":
      return "aiff";
    default:
      return "bin";
  }
}

function runProcess(command: string, args: string[], timeoutMs: number): Promise<ProcessResult> {
  return new Promise((resolve, reject) => {
    let child;
    try {
      child = spawn(command, args, { stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
    } catch (error) {
      reject(error);
      return;
    }
    let stdout = "";
    let stderr = "";
    let settled = false;
    const finish = (error: Error | null, code: number | null): void => {
      if (settled) {
        return;
      }
      settled = true;
      clearTimeout(timer);
      if (error) {
        reject(error);
      } else if (code !== 0) {
        reject(new Error(`${command} exited with code ${code}: ${stderr.trim().slice(0, 500)}`));
      } else {
        resolve({ stdout, stderr });
      }
    };
    const timer = setTimeout(() => {
      try {
        child.kill("SIGKILL");
      } catch {
        // ignore
      }
      finish(new Error(`${command} timed out after ${timeoutMs} ms`), null);
    }, timeoutMs);

    child.stdout?.on("data", (chunk: Buffer) => {
      stdout = (stdout + chunk.toString("utf8")).slice(-4096);
    });
    child.stderr?.on("data", (chunk: Buffer) => {
      stderr = (stderr + chunk.toString("utf8")).slice(-4096);
    });
    child.on("error", (error) => finish(error, null));
    child.on("close", (code) => finish(null, code));
  });
}

/** Only Apple's public preview CDN hosts are allowed for external melodies. */
export function isAllowedMelodyUrl(url: string, allowAnyHost = false): boolean {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") {
      return false;
    }
    if (allowAnyHost) {
      return true;
    }
    const host = parsed.hostname.toLowerCase();
    return (
      host === "apple.com" ||
      host.endsWith(".apple.com") ||
      host === "mzstatic.com" ||
      host.endsWith(".mzstatic.com")
    );
  } catch {
    return false;
  }
}

async function fetchExternalMelody(
  url: string,
  fetchImpl: typeof fetch,
  allowAnyHost: boolean,
): Promise<{ bytes: Buffer; mimeType: string }> {
  if (!isAllowedMelodyUrl(url, allowAnyHost)) {
    throw new Error("Melody preview URL is not an allowed Apple host.");
  }
  const response = await fetchImpl(url, {
    method: "GET",
    headers: { Accept: "audio/*" },
    redirect: "error",
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) {
    throw new Error(`Melody preview download failed (status ${response.status}).`);
  }
  const declared = Number(response.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > MAX_MELODY_BYTES) {
    throw new Error("Melody preview is too large.");
  }
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length === 0 || bytes.length > MAX_MELODY_BYTES) {
    throw new Error("Melody preview is empty or too large.");
  }
  const sniffed = sniffAudioMime(bytes);
  if (!sniffed) {
    throw new Error("Melody preview is not recognisable audio.");
  }
  return { bytes, mimeType: sniffed };
}

/**
 * Builds the server-side final mix with FFmpeg: the voice recording at the
 * sender's chosen voice volume, the melody looped underneath at the chosen
 * music volume, a short melody-only prelude, and sidechain ducking of the
 * music whenever the voice is present. Output is a browser-friendly MP3.
 *
 * Any failure throws; the publish route catches it and keeps the gift usable
 * with the live browser mixer as a fallback.
 */
export class FinalMixService {
  private readonly ffmpegPath: string;
  private readonly ffprobePath: string;
  private readonly logger: Pick<FastifyBaseLogger, "warn" | "info">;
  private readonly fetchImpl: typeof fetch;
  private readonly allowAnyMelodyHost: boolean;

  constructor(options: FinalMixServiceOptions) {
    this.ffmpegPath = options.ffmpegPath;
    this.ffprobePath = options.ffprobePath;
    this.logger = options.logger;
    this.fetchImpl = options.fetchImpl ?? ((input, init) => fetch(input, init));
    this.allowAnyMelodyHost = options.allowAnyMelodyHost ?? false;
  }

  async createFinalMix(input: FinalMixInput): Promise<Buffer> {
    const workDir = await mkdtemp(join(tmpdir(), "littlehello-mix-"));
    try {
      const voiceSniffed = sniffAudioMime(input.voiceBytes);
      if (!voiceSniffed) {
        throw new Error("Voice recording is not recognisable audio.");
      }
      const voicePath = join(workDir, `voice.${extensionForMime(voiceSniffed)}`);
      await writeFile(voicePath, input.voiceBytes);

      let voiceDuration: number | null = null;
      try {
        const probe = await runProcess(
          this.ffprobePath,
          [
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "default=nw=1:nk=1",
            voicePath,
          ],
          15_000,
        );
        const parsed = Number.parseFloat(probe.stdout.trim());
        if (Number.isFinite(parsed) && parsed > 0) {
          voiceDuration = parsed;
        }
      } catch (error) {
        this.logger.warn({ err: error }, "Could not probe voice duration; using client hint");
      }
      const voiceSeconds = Math.min(
        MAX_VOICE_SECONDS,
        Math.max(0.15, voiceDuration ?? (input.voiceDurationMs ?? 11_000) / 1000),
      );

      // Melody source: placeholder synth, or a verified Apple preview.
      let melodyPath: string | null = null;
      let melodyMime: string | null = null;
      let externalMelody: { bytes: Buffer; mimeType: string } | null = null;
      let placeholderMelody: MelodyDescriptor | null = null;
      if (input.melodySlug !== "none") {
        if (input.melodyExternal) {
          externalMelody = await fetchExternalMelody(
            input.melodyExternal.previewUrl,
            this.fetchImpl,
            this.allowAnyMelodyHost,
          );
        } else {
          placeholderMelody = findMelody(input.melodySlug) ?? null;
        }
      }

      const hasMelody = Boolean(externalMelody || placeholderMelody);
      const preludeSeconds = hasMelody ? FINAL_MIX_PRELUDE_SECONDS : 0;
      const totalSeconds = Math.min(
        MAX_VOICE_SECONDS + FINAL_MIX_PRELUDE_SECONDS,
        Math.max(0.5, preludeSeconds + voiceSeconds + TAIL_SECONDS),
      );

      if (externalMelody) {
        melodyMime = externalMelody.mimeType;
        melodyPath = join(workDir, `melody.${extensionForMime(melodyMime)}`);
        await writeFile(melodyPath, externalMelody.bytes);
      } else if (placeholderMelody) {
        melodyMime = "audio/wav";
        melodyPath = join(workDir, "melody.wav");
        await writeFile(melodyPath, synthesizePlaceholderMelody(placeholderMelody, totalSeconds));
      }

      const outputPath = join(workDir, "final.mp3");
      const args: string[] = ["-y", "-hide_banner", "-loglevel", "error", "-nostdin", "-i", voicePath];
      if (melodyPath) {
        args.push("-stream_loop", "-1", "-i", melodyPath);
      }

      const voiceVolume = Math.max(0, Math.min(1, input.voiceVolume)).toFixed(3);
      const musicVolume = Math.max(0, Math.min(1, input.musicVolume)).toFixed(3);
      let filter: string;
      if (melodyPath) {
        const delayMs = Math.round(preludeSeconds * 1000);
        filter = [
          `[0:a]aresample=44100,aformat=channel_layouts=stereo,volume=${voiceVolume},asplit=2[voice_out][voice_sc]`,
          `[1:a]aresample=44100,aformat=channel_layouts=stereo,volume=${musicVolume},atrim=0:${totalSeconds.toFixed(3)},asetpts=PTS-STARTPTS[music]`,
          `[music][voice_sc]sidechaincompress=threshold=0.02:ratio=4:attack=15:release=350:makeup=1[ducked]`,
          `[voice_out]adelay=${delayMs}:all=1[voice_delayed]`,
          `[ducked][voice_delayed]amix=inputs=2:duration=longest:dropout_transition=0:normalize=0,alimiter=limit=0.95[mix]`,
        ].join(";");
      } else {
        filter = `[0:a]aresample=44100,aformat=channel_layouts=stereo,volume=${voiceVolume},alimiter=limit=0.95[mix]`;
      }
      args.push(
        "-filter_complex",
        filter,
        "-map",
        "[mix]",
        "-t",
        totalSeconds.toFixed(3),
        "-c:a",
        "libmp3lame",
        "-b:a",
        "128k",
        "-ar",
        "44100",
        "-ac",
        "2",
        "-f",
        "mp3",
        outputPath,
      );

      await runProcess(this.ffmpegPath, args, FFMPEG_TIMEOUT_MS);
      const output = await readFile(outputPath);
      if (output.length === 0) {
        throw new Error("FFmpeg produced an empty final mix.");
      }
      return output;
    } finally {
      await rm(workDir, { recursive: true, force: true }).catch(() => undefined);
    }
  }
}
