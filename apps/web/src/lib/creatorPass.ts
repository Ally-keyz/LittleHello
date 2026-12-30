export interface SavedGiftEntry {
  kind: "SINGLE" | "GROUP";
  id: string;
  recipientName: string;
  occasion: string;
  manageUrl: string;
  shareUrl: string;
  pin?: string | null;
  createdAt: string;
}

export interface CreatorPass {
  version: 1;
  username: string;
  secretKey: string;
  createdAt: string;
  gifts: SavedGiftEntry[];
}

const STORAGE_KEY = "littlehello.creator_pass.v1";
const VAULT_KEY = "littlehello.creator_vault.v1";
const COOKIE_NAME = "lh_creator_pass";
/** 400 days (maximum persistent cookie lifetime allowed by modern browsers). */
const COOKIE_MAX_AGE_SECONDS = 400 * 24 * 60 * 60;

const ADJECTIVES = ["warm", "bright", "kind", "soft", "sweet", "calm", "bold", "sunny"];
const NOUNS = ["echo", "note", "voice", "spark", "chime", "wave", "story", "glow"];

function randomInt(max: number): number {
  const arr = new Uint32Array(1);
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    crypto.getRandomValues(arr);
    return (arr[0] ?? 0) % max;
  }
  return Math.floor(Math.random() * max);
}

function randomChunk(length = 4): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "";
  for (let i = 0; i < length; i += 1) {
    out += chars[randomInt(chars.length)];
  }
  return out;
}

export function generateUsername(seedName?: string): string {
  const clean = (seedName ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .slice(0, 10);
  const digits = String(1000 + randomInt(9000));
  if (clean.length >= 2) {
    return `${clean}-${NOUNS[randomInt(NOUNS.length)]}-${digits}`;
  }
  return `${ADJECTIVES[randomInt(ADJECTIVES.length)]}-${NOUNS[randomInt(NOUNS.length)]}-${digits}`;
}

export function generateSecretKey(): string {
  return `LH-${randomChunk(4)}-${randomChunk(4)}-${randomChunk(4)}`;
}

function writeCookie(pass: CreatorPass): void {
  try {
    const minimal = JSON.stringify({ u: pass.username, k: pass.secretKey });
    document.cookie = `${COOKIE_NAME}=${encodeURIComponent(minimal)}; Max-Age=${COOKIE_MAX_AGE_SECONDS}; Path=/; SameSite=Lax`;
  } catch {
    // Cookies may be disabled in private contexts; localStorage still persists.
  }
}

function clearCookie(): void {
  try {
    document.cookie = `${COOKIE_NAME}=; Max-Age=0; Path=/; SameSite=Lax`;
  } catch {
    // ignore
  }
}

function readCookie(): { username: string; secretKey: string } | null {
  try {
    const match = document.cookie
      .split("; ")
      .find((row) => row.startsWith(`${COOKIE_NAME}=`));
    if (!match) {
      return null;
    }
    const raw = decodeURIComponent(match.slice(COOKIE_NAME.length + 1));
    const parsed = JSON.parse(raw) as { u?: unknown; k?: unknown };
    if (typeof parsed.u === "string" && typeof parsed.k === "string") {
      return { username: parsed.u, secretKey: parsed.k };
    }
  } catch {
    // ignore malformed cookies
  }
  return null;
}

function readVault(): Record<string, CreatorPass> {
  try {
    const raw = localStorage.getItem(VAULT_KEY);
    if (!raw) {
      return {};
    }
    const parsed = JSON.parse(raw) as Record<string, CreatorPass>;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function writeVault(pass: CreatorPass): void {
  try {
    const vault = readVault();
    vault[pass.username.toLowerCase()] = pass;
    localStorage.setItem(VAULT_KEY, JSON.stringify(vault));
  } catch {
    // ignore storage quota errors
  }
}

function saveActivePass(pass: CreatorPass): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(pass));
  } catch {
    // ignore
  }
  writeVault(pass);
  writeCookie(pass);
}

export function getActiveCreatorPass(): CreatorPass | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as CreatorPass;
      if (parsed && typeof parsed.username === "string" && typeof parsed.secretKey === "string") {
        return {
          version: 1,
          username: parsed.username,
          secretKey: parsed.secretKey,
          createdAt: parsed.createdAt || new Date().toISOString(),
          gifts: Array.isArray(parsed.gifts) ? parsed.gifts : [],
        };
      }
    }
  } catch {
    // fall through to cookie
  }
  const cookie = readCookie();
  if (cookie) {
    const vault = readVault();
    const match = vault[cookie.username.toLowerCase()];
    if (match && match.secretKey === cookie.secretKey) {
      saveActivePass(match);
      return match;
    }
  }
  return null;
}

export function getOrCreateCreatorPass(seedName?: string): CreatorPass {
  const existing = getActiveCreatorPass();
  if (existing) {
    return existing;
  }
  const pass: CreatorPass = {
    version: 1,
    username: generateUsername(seedName),
    secretKey: generateSecretKey(),
    createdAt: new Date().toISOString(),
    gifts: [],
  };
  saveActivePass(pass);
  return pass;
}

export function saveGiftToCreatorPass(entry: SavedGiftEntry, seedName?: string): CreatorPass {
  const pass = getOrCreateCreatorPass(seedName);
  const filtered = pass.gifts.filter((item) => !(item.kind === entry.kind && item.id === entry.id));
  const updated: CreatorPass = {
    ...pass,
    gifts: [entry, ...filtered].slice(0, 100),
  };
  saveActivePass(updated);
  return updated;
}

export function removeGiftFromCreatorPass(kind: "SINGLE" | "GROUP", id: string): CreatorPass | null {
  const pass = getActiveCreatorPass();
  if (!pass) {
    return null;
  }
  const updated: CreatorPass = {
    ...pass,
    gifts: pass.gifts.filter((item) => !(item.kind === kind && item.id === id)),
  };
  saveActivePass(updated);
  return updated;
}

export function signInWithCredentials(username: string, secretKey: string): CreatorPass | null {
  const normalizedUser = username.trim().toLowerCase();
  const normalizedKey = secretKey.trim().toUpperCase();
  if (!normalizedUser || !normalizedKey) {
    return null;
  }
  const vault = readVault();
  const found = vault[normalizedUser];
  if (found && found.secretKey.toUpperCase() === normalizedKey) {
    saveActivePass(found);
    return found;
  }
  return null;
}

export function importCreatorPassFile(
  jsonText: string,
): { ok: true; pass: CreatorPass } | { ok: false; message: string } {
  try {
    const parsed = JSON.parse(jsonText) as Partial<CreatorPass>;
    if (
      typeof parsed.username !== "string" ||
      parsed.username.trim().length < 2 ||
      typeof parsed.secretKey !== "string" ||
      !parsed.secretKey.trim().startsWith("LH-")
    ) {
      return {
        ok: false,
        message: "This file does not look like a valid LittleHello key pass.",
      };
    }
    const pass: CreatorPass = {
      version: 1,
      username: parsed.username.trim(),
      secretKey: parsed.secretKey.trim().toUpperCase(),
      createdAt:
        typeof parsed.createdAt === "string" ? parsed.createdAt : new Date().toISOString(),
      gifts: Array.isArray(parsed.gifts) ? parsed.gifts : [],
    };
    saveActivePass(pass);
    return { ok: true, pass };
  } catch {
    return {
      ok: false,
      message: "Could not read that file. Please choose your downloaded LittleHello .json pass.",
    };
  }
}

export function signOutCreatorPass(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
  clearCookie();
}

export function downloadCreatorPassFile(pass: CreatorPass): void {
  const payload = JSON.stringify(
    {
      app: "LittleHello",
      note: "Keep this file safe! Upload it anytime on LittleHello to restore your username, secret key, and saved gifts.",
      ...pass,
    },
    null,
    2,
  );
  const blob = new Blob([payload], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `littlehello-pass-${pass.username}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
