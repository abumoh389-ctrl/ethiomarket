import { useCallback, useMemo, useRef, useState } from "react";
import { ImagePlus, Loader2, MoveLeft, MoveRight, Send, X } from "lucide-react";

import Modal from "../Modal";
import AuthGateDialog from "../AuthGateDialog";
import useAuth from "../../hooks/useAuth";
import usePhotoPost from "../../hooks/usePhotoPost";
import useLanguage from "../../context/LanguageContext";
import { supabase } from "../../services/supabase";
import HashtagAutocomplete from "./HashtagAutocomplete";
import {
  ALLOWED_IMAGE_TYPES,
  MAX_CAPTION_LENGTH,
  MAX_HASHTAGS_PER_POST,
  MAX_IMAGE_BYTES,
  MAX_IMAGES_PER_POST,
  POST_CATEGORIES,
  POST_VISIBILITIES,
  categoryLabelKey,
} from "../../lib/photoscroll/photoPostMeta";
import "./PhotoComposer.css";

const PHOTO_BUCKET = "photoscroll";

function sanitiseFileName(name) {
  return String(name || "photo")
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80) || "photo";
}

function buildUploadPath(userId, file) {
  return `${PHOTO_BUCKET}/${userId}/${crypto.randomUUID()}-${sanitiseFileName(file.name)}`;
}

/**
 * PhotoComposer
 *
 * PhotoScroll post creation surface:
 *   - multi-image picker (click input + drag-and-drop) capped at 5 files of
 *     5 MB each, with previews, per-image remove, and reorder controls;
 *   - per-file upload progress into the "photoscroll" storage bucket under
 *     `photoscroll/${userId}/${uuid}-${filename}`, with retry for failed
 *     uploads;
 *   - caption textarea bounded at 2200 characters with a live counter;
 *   - hashtag chips via HashtagAutocomplete, category select, visibility
 *     select;
 *   - publish calls usePhotoPost.createPost with the uploaded storage paths
 *     and hands the created post to onSuccess.
 *
 * Guest attempts open AuthGateDialog instead of failing silently.
 *
 * Requirement refs: 2.1–2.11, 4.1, 4.2
 */
export default function PhotoComposer({ open = true, onClose, onSuccess }) {
  const { user } = useAuth();
  const { createPost, loading: publishing, error: publishError, clearError } = usePhotoPost();
  const { t } = useLanguage();

  const inputRef = useRef(null);
  const [files, setFiles] = useState([]);
  const [caption, setCaption] = useState("");
  const [hashtags, setHashtags] = useState([]);
  const [category, setCategory] = useState("other");
  const [visibility, setVisibility] = useState("public");
  const [dragging, setDragging] = useState(false);
  const [gateOpen, setGateOpen] = useState(false);
  const [error, setError] = useState(null);
  const [published, setPublished] = useState(false);

  const uploads = useMemo(
    () => files.map((entry) => ({ ...entry })),
    [files]
  );

  const addFiles = useCallback((incoming) => {
    setError(null);
    setPublished(false);

    setFiles((current) => {
      const next = [...current];

      for (const file of incoming) {
        if (next.length >= MAX_IMAGES_PER_POST) break;

        if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
          setError(`${file.name}: ${t("maxFileSize")}`);
          continue;
        }

        if (file.size > MAX_IMAGE_BYTES) {
          setError(`${file.name}: ${t("maxFileSize")}`);
          continue;
        }

        next.push({
          id: `${file.name}-${file.size}-${crypto.randomUUID()}`,
          file,
          previewUrl: URL.createObjectURL(file),
          storagePath: null,
          progress: 0,
          status: "ready",
        });
      }

      if (next.length >= MAX_IMAGES_PER_POST) {
        setError(t("photoLimit"));
      }

      return next.slice(0, MAX_IMAGES_PER_POST);
    });
  }, [t]);

  function removeFile(id) {
    setFiles((current) => {
      const target = current.find((entry) => entry.id === id);

      if (target?.previewUrl) {
        URL.revokeObjectURL(target.previewUrl);
      }

      return current.filter((entry) => entry.id !== id);
    });
  }

  function moveFile(id, delta) {
    setFiles((current) => {
      const index = current.findIndex((entry) => entry.id === id);
      const target = index + delta;

      if (index < 0 || target < 0 || target >= current.length) {
        return current;
      }

      const next = [...current];

      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);

      return next;
    });
  }

  const uploadOne = useCallback(async (entry) => {
    setFiles((current) =>
      current.map((item) =>
        item.id === entry.id
          ? { ...item, status: "uploading", progress: 15 }
          : item
      )
    );

    const path = buildUploadPath(user.id, entry.file);

    const { error: uploadError } = await supabase.storage
      .from(PHOTO_BUCKET)
      .upload(path, entry.file, {
        cacheControl: "3600",
        contentType: entry.file.type,
        upsert: false,
      });

    if (uploadError) {
      setFiles((current) =>
        current.map((item) =>
          item.id === entry.id
            ? { ...item, status: "failed", progress: 0, storagePath: null }
            : item
        )
      );

      throw uploadError;
    }

    setFiles((current) =>
      current.map((item) =>
        item.id === entry.id
          ? { ...item, status: "done", progress: 100, storagePath: path }
          : item
      )
    );

    return path;
  }, [user]);

  async function handlePublish() {
    clearError();
    setError(null);

    if (!user) {
      setGateOpen(true);
      return;
    }

    if (files.length === 0) {
      setError(t("photoLimit"));
      return;
    }

    if (caption.length > MAX_CAPTION_LENGTH) {
      setError(t("caption"));
      return;
    }

    const paths = [];

    try {
      for (const entry of uploads) {
        const path = entry.storagePath || (await uploadOne(entry));

        paths.push(path);
      }
    } catch (err) {
      setError(err?.message || "Upload failed.");
      return;
    }

    const created = await createPost({
      caption,
      category,
      visibility,
      hashtags: hashtags.slice(0, MAX_HASHTAGS_PER_POST),
      images: paths,
    });

    if (!created) return;

    setPublished(true);

    onSuccess?.(created);

    window.setTimeout(() => {
      for (const entry of files) {
        if (entry.previewUrl) URL.revokeObjectURL(entry.previewUrl);
      }

      setFiles([]);
      setCaption("");
      setHashtags([]);
      setCategory("other");
      setVisibility("public");
      setPublished(false);
      onClose?.();
    }, 900);
  }

  if (!open) return null;

  if (!user) {
    return (
      <AuthGateDialog
        open={gateOpen || open}
        onClose={() => {
          setGateOpen(false);
          onClose?.();
        }}
        reason={`${t("createPost")} — ${t("signIn")}`}
        intendedAction={{ type: "photo_post_create" }}
      />
    );
  }

  const canPublish =
    files.length > 0 &&
    files.every((entry) => entry.status === "ready" || entry.status === "done") &&
    !publishing;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t("createPost")}
      className="photo-composer-modal"
      closeLabel={t("clear")}
    >
      <div className="photo-composer">
        <div
          className={`photo-composer-dropzone ${dragging ? "dragging" : ""}`}
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            addFiles(Array.from(event.dataTransfer?.files || []));
          }}
        >
          <button
            type="button"
            className="photo-composer-pick"
            onClick={() => inputRef.current?.click()}
            aria-label={t("uploadPhotos")}
          >
            <ImagePlus size={20} />
            {t("uploadPhotos")}
          </button>

          <input
            ref={inputRef}
            type="file"
            accept={ALLOWED_IMAGE_TYPES.join(",")}
            multiple
            hidden
            onChange={(event) => {
              addFiles(Array.from(event.target.files || []));
              event.target.value = "";
            }}
          />

          <p className="photo-composer-hint">{t("photoLimit")}</p>
          <p className="photo-composer-hint">{t("maxFileSize")}</p>
        </div>

        {uploads.length > 0 && (
          <ul className="photo-composer-previews" aria-label={t("uploadPhotos")}>
            {uploads.map((entry, index) => (
              <li key={entry.id} className="photo-composer-preview">
                <img src={entry.previewUrl} alt="" loading="lazy" />

                <div
                  className="photo-composer-progress"
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={entry.progress}
                />

                <div className="photo-composer-preview-actions">
                  <button
                    type="button"
                    onClick={() => moveFile(entry.id, -1)}
                    disabled={index === 0}
                    aria-label={`Move photo ${index + 1} earlier`}
                  >
                    <MoveLeft size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveFile(entry.id, 1)}
                    disabled={index === uploads.length - 1}
                    aria-label={`Move photo ${index + 1} later`}
                  >
                    <MoveRight size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeFile(entry.id)}
                    aria-label={`${t("deletePost")} ${index + 1}`}
                  >
                    <X size={14} />
                  </button>
                </div>

                {entry.status === "failed" && (
                  <button
                    type="button"
                    className="photo-composer-retry"
                    aria-label={`Retry upload for photo ${index + 1}`}
                    onClick={() => uploadOne(entry).catch(() => {})}
                  >
                    Retry
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}

        <label className="photo-composer-label" htmlFor="photo-composer-caption">
          {t("caption")}
        </label>

        <textarea
          id="photo-composer-caption"
          className="photo-composer-caption"
          value={caption}
          maxLength={MAX_CAPTION_LENGTH}
          placeholder={t("addCaption")}
          onChange={(event) => setCaption(event.target.value)}
        />

        <div className="photo-composer-counter" aria-live="polite">
          {caption.length}/{MAX_CAPTION_LENGTH}
        </div>

        <label className="photo-composer-label" htmlFor="photo-composer-category">
          {t("selectCategory")}
        </label>

        <select
          id="photo-composer-category"
          value={category}
          onChange={(event) => setCategory(event.target.value)}
        >
          {POST_CATEGORIES.map((option) => (
            <option key={option} value={option}>
              {t(categoryLabelKey(option))}
            </option>
          ))}
        </select>

        <label className="photo-composer-label" htmlFor="photo-composer-visibility">
          {t("postVisibility")}
        </label>

        <select
          id="photo-composer-visibility"
          value={visibility}
          onChange={(event) => setVisibility(event.target.value)}
        >
          {POST_VISIBILITIES.map((option) => (
            <option key={option} value={option}>
              {option === "public"
                ? t("public")
                : option === "followers"
                  ? t("followersOnly")
                  : t("private")}
            </option>
          ))}
        </select>

        <label className="photo-composer-label">{t("addHashtags")}</label>

        <HashtagAutocomplete value={hashtags} onChange={setHashtags} />

        {(error || publishError) && (
          <p className="photo-composer-error" role="alert">
            {error || publishError}
          </p>
        )}

        {published && (
          <p className="photo-composer-success" role="status">
            {t("postPublished")}
          </p>
        )}

        <button
          type="button"
          className="em-button em-button-primary photo-composer-publish"
          onClick={handlePublish}
          disabled={!canPublish}
          aria-label={t("publish")}
        >
          {publishing ? <Loader2 size={18} className="spin" /> : <Send size={18} />}
          {publishing ? t("publishing") : t("publish")}
        </button>
      </div>
    </Modal>
  );
}
