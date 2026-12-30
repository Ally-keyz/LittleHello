import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { Link } from "react-router";
import {
  downloadCreatorPassFile,
  importCreatorPassFile,
  signInWithCredentials,
  signOutCreatorPass,
  type CreatorPass,
} from "../../lib/creatorPass.js";
import { Button } from "../Button/Button.js";
import { CloseIcon, LockIcon, UploadIcon } from "../Icons.js";

export interface CreatorPassModalProps {
  activePass: CreatorPass | null;
  onPassChange: (pass: CreatorPass | null) => void;
  onClose: () => void;
}

/**
 * Returning-creator sign-in / continue modal. Lets users:
 * - Continue straight to their previously created gifts when already signed in
 * - Log in with their generated username + secret key
 * - Or upload the small `.json` key pass file they downloaded when creating a gift
 */
export function CreatorPassModal({ activePass, onPassChange, onClose }: CreatorPassModalProps) {
  const [username, setUsername] = useState("");
  const [secretKey, setSecretKey] = useState("");
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const handleLogin = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const matched = signInWithCredentials(username, secretKey);
    if (!matched) {
      setError(
        "We couldn’t match that username and secret key in this browser. Try uploading your downloaded .json key file instead.",
      );
      return;
    }
    setError(null);
    onPassChange(matched);
  };

  const handleFileUpload = async (event: ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) {
      return;
    }
    const text = await file.text();
    const result = importCreatorPassFile(text);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setError(null);
    onPassChange(result.pass);
  };

  const handleSignOut = (): void => {
    signOutCreatorPass();
    onPassChange(null);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/45 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="creator-pass-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="flex max-h-[90dvh] w-full max-w-[460px] flex-col gap-4 overflow-y-auto rounded-2xl border border-border bg-surface p-5 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
              <LockIcon size={18} />
            </span>
            <div>
              <h2
                id="creator-pass-modal-title"
                className="font-display text-lg font-bold leading-tight text-ink"
              >
                {activePass ? "Welcome back" : "Continue with your key"}
              </h2>
              <p className="text-xs text-ink-muted">
                {activePass
                  ? `Signed in as ${activePass.username}`
                  : "Sign in with your username & secret key or upload your key file."}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border text-ink-muted hover:border-accent hover:text-ink"
          >
            <CloseIcon size={16} />
          </button>
        </div>

        {activePass ? (
          <div className="flex flex-col gap-3">
            <div className="rounded-xl border border-border bg-bg p-3 font-mono text-xs">
              <div className="flex justify-between gap-2">
                <span className="text-ink-muted">Username</span>
                <span className="font-semibold text-ink">{activePass.username}</span>
              </div>
              <div className="mt-1.5 flex justify-between gap-2">
                <span className="text-ink-muted">Secret key</span>
                <span className="font-semibold text-ink">{activePass.secretKey}</span>
              </div>
            </div>

            {activePass.gifts.length > 0 ? (
              <div className="flex flex-col gap-2">
                <span className="font-mono text-[0.6rem] uppercase tracking-[0.1em] text-ink-muted">
                  Your saved gifts ({activePass.gifts.length})
                </span>
                <ul className="flex flex-col gap-1.5">
                  {activePass.gifts.map((item) => (
                    <li
                      key={`${item.kind}-${item.id}`}
                      className="flex items-center justify-between gap-2 rounded-xl border border-border bg-bg px-3 py-2"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-display text-sm font-semibold text-ink">
                          For {item.recipientName}
                        </p>
                        <p className="font-mono text-[0.6rem] uppercase text-ink-muted">
                          {item.kind === "GROUP" ? "Group Surprise" : "Single Gift"}
                          {item.pin ? ` · PIN ${item.pin}` : ""}
                        </p>
                      </div>
                      <Link
                        to={item.manageUrl}
                        onClick={onClose}
                        className="shrink-0 rounded-lg border border-accent/40 bg-accent-soft px-2.5 py-1.5 text-xs font-semibold text-accent no-underline hover:bg-accent-fill hover:text-on-accent"
                      >
                        Open
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <p className="rounded-xl border border-dashed border-border bg-bg p-3 text-center text-xs text-ink-muted">
                No gifts saved under this key yet. Create a gift and it will appear here automatically.
              </p>
            )}

            <div className="flex flex-col gap-2 sm:flex-row">
              <Button
                to="/dashboard"
                size="md"
                fullWidth
                onClick={onClose}
              >
                Open Dashboard
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="md"
                fullWidth
                onClick={() => downloadCreatorPassFile(activePass)}
              >
                Download key file
              </Button>
            </div>
            <Button type="button" variant="ghost" size="md" fullWidth onClick={handleSignOut}>
              Sign out
            </Button>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            <form className="flex flex-col gap-3" onSubmit={handleLogin}>
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="pass-username"
                  className="font-mono text-[0.6rem] font-medium uppercase tracking-[0.1em] text-ink-muted"
                >
                  Username
                </label>
                <input
                  id="pass-username"
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.currentTarget.value)}
                  placeholder="e.g. amina-echo-4821"
                  className="h-10 rounded-xl border-[1.5px] border-border-strong bg-bg px-3 font-mono text-xs text-ink focus:border-accent focus:outline-none"
                  required
                />
              </div>
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="pass-secret"
                  className="font-mono text-[0.6rem] font-medium uppercase tracking-[0.1em] text-ink-muted"
                >
                  Secret key
                </label>
                <input
                  id="pass-secret"
                  type="text"
                  value={secretKey}
                  onChange={(e) => setSecretKey(e.currentTarget.value)}
                  placeholder="LH-XXXX-XXXX-XXXX"
                  className="h-10 rounded-xl border-[1.5px] border-border-strong bg-bg px-3 font-mono text-xs text-ink focus:border-accent focus:outline-none"
                  required
                />
              </div>
              <Button type="submit" fullWidth size="md">
                Log in &amp; continue
              </Button>
            </form>

            <div className="flex items-center gap-2 text-[0.65rem] uppercase tracking-[0.1em] text-ink-muted">
              <span className="h-px flex-1 bg-border" />
              <span>or</span>
              <span className="h-px flex-1 bg-border" />
            </div>

            <div>
              <input
                ref={fileRef}
                id="pass-file-upload"
                type="file"
                accept="application/json,.json"
                className="sr-only"
                onChange={(e) => void handleFileUpload(e)}
              />
              <Button
                type="button"
                variant="secondary"
                fullWidth
                size="md"
                leadingIcon={<UploadIcon size={16} />}
                onClick={() => fileRef.current?.click()}
              >
                Upload downloaded key file (.json)
              </Button>
            </div>

            {error ? (
              <p className="rounded-xl border border-danger/30 bg-danger/5 px-3 py-2 text-xs font-semibold text-danger" role="alert">
                {error}
              </p>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}
