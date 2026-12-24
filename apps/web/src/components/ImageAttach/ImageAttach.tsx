import { useRef, useState, type ChangeEvent } from "react";
import { LIMITS } from "@littlehello/shared";
import type { GiftImage } from "../../state/draftContext.js";
import { useDraft } from "../../state/useDraft.js";
import { CloseIcon, UploadIcon } from "../Icons.js";

const ACCEPTED_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/avif",
]);
const ACCEPT_ATTR = "image/jpeg,image/png,image/webp,image/gif,image/avif";
const MAX_PHOTOS = LIMITS.giftImagesMax;
const MAX_MB = Math.round(LIMITS.giftImageBytesMax / (1024 * 1024));

/**
 * Compact optional gift photo picker (up to LIMITS.giftImagesMax). All
 * selected photos fit in one row of 44px thumbnails beside the add button so
 * the Dedication step never needs vertical scrolling. Files and object URLs
 * stay in the in-memory draft; Preview shows them before publish and the API
 * uploads them to Cloudinary at publish time.
 */
export function ImageAttach() {
  const { draft, setImages } = useDraft();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [error, setError] = useState<string | null>(null);
  const images = draft.images;
  const remaining = MAX_PHOTOS - images.length;

  const handleChange = (event: ChangeEvent<HTMLInputElement>): void => {
    const files = Array.from(event.currentTarget.files ?? []);
    // Allow picking the same files again after removing them.
    event.currentTarget.value = "";
    if (files.length === 0) {
      return;
    }

    const accepted: GiftImage[] = [];
    const problems = new Set<string>();
    for (const file of files) {
      if (!ACCEPTED_TYPES.has(file.type)) {
        problems.add("only JPG, PNG, WebP, GIF or AVIF images");
        continue;
      }
      if (file.size > LIMITS.giftImageBytesMax) {
        problems.add(`each image must be ${MAX_MB} MB or smaller`);
        continue;
      }
      if (images.length + accepted.length >= MAX_PHOTOS) {
        problems.add(`you can attach up to ${MAX_PHOTOS} photos`);
        continue;
      }
      accepted.push({
        blob: file,
        url: URL.createObjectURL(file),
        mimeType: file.type,
        fileName: file.name || "photo",
        sizeBytes: file.size,
      });
    }

    if (accepted.length > 0) {
      setImages([...images, ...accepted]);
    }
    setError(problems.size > 0 ? `Some photos were skipped: ${Array.from(problems).join("; ")}.` : null);
  };

  const removeAt = (index: number): void => {
    setImages(images.filter((_, itemIndex) => itemIndex !== index));
    setError(null);
    inputRef.current?.focus();
  };

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[0.5625rem] font-medium uppercase leading-none tracking-[0.08em] text-ink-muted">
          Attach photos (optional)
        </span>
        {images.length > 0 ? (
          <span className="font-mono text-[0.5625rem] font-medium tabular-nums leading-none text-ink-muted">
            {images.length} / {MAX_PHOTOS}
          </span>
        ) : null}
      </div>
      <input
        ref={inputRef}
        id="gift-image-input"
        className="sr-only"
        type="file"
        accept={ACCEPT_ATTR}
        multiple
        onChange={handleChange}
        aria-describedby={
          error ? "gift-image-error" : images.length === 0 ? "gift-image-helper" : undefined
        }
      />

      <div className="flex items-center gap-0.5">
        {images.map((image, index) => (
          <button
            key={image.url}
            type="button"
            className="group relative h-11 w-11 shrink-0 overflow-hidden rounded-xl border-0 bg-transparent p-0 text-left"
            aria-label={`Remove photo ${index + 1} (${image.fileName})`}
            title="Remove photo"
            data-draft-photo="true"
            onClick={() => removeAt(index)}
          >
            <img
              src={image.url}
              alt={`Selected photo ${index + 1} preview`}
              className="block h-full w-full rounded-xl object-cover"
            />
            <span
              className="absolute right-0 top-0 inline-flex h-5 w-5 items-center justify-center rounded-bl-xl bg-ink text-white transition-colors group-hover:bg-danger"
              aria-hidden="true"
            >
              <CloseIcon size={11} />
            </span>
          </button>
        ))}
        {remaining > 0 ? (
          <label
            htmlFor="gift-image-input"
            className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-1.5 rounded-xl border-[1.5px] border-border-strong bg-surface px-3 text-[0.78rem] font-semibold leading-none text-ink transition-colors hover:border-accent hover:bg-accent-soft focus-within:border-accent"
            title={`Add photos (${MAX_MB} MB max each)`}
          >
            <UploadIcon aria-hidden="true" />
            <span className={images.length > 0 ? "sr-only" : undefined}>
              {images.length > 0 ? "Add more photos" : "Add photos"}
            </span>
          </label>
        ) : null}
      </div>

      {error ? (
        <p
          id="gift-image-error"
          className="text-[0.72rem] font-semibold leading-snug text-danger"
          role="alert"
        >
          {error}
        </p>
      ) : images.length === 0 ? (
        <p id="gift-image-helper" className="text-[0.68rem] leading-snug text-ink-muted">
          Up to {MAX_PHOTOS} photos ({MAX_MB} MB each) — they fade in around your voice at the end.
        </p>
      ) : null}
    </div>
  );
}
