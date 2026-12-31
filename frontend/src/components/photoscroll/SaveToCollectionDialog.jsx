import { useMemo, useState } from "react";
import { BookmarkCheck, BookmarkPlus, Check, FolderPlus, Loader2 } from "lucide-react";

import Modal from "../Modal";
import AuthGateDialog from "../AuthGateDialog";
import useAuth from "../../hooks/useAuth";
import useLanguage from "../../context/LanguageContext";
import { apiDelete, apiPost } from "../../services/api";
import "./SaveToCollectionDialog.css";

function collectionsStorageKey(userId) {
  return `photoscroll:collections:${userId}`;
}

function loadCollections(userId, fallbackName) {
  if (!userId) return [];

  try {
    const raw = sessionStorage.getItem(collectionsStorageKey(userId));

    const parsed = raw ? JSON.parse(raw) : null;

    if (Array.isArray(parsed) && parsed.length > 0) return parsed;
  } catch {
    // Corrupt storage falls through to the default collection.
  }

  return [{ id: "default", name: fallbackName, isDefault: true }];
}

/**
 * SaveToCollectionDialog
 *
 * Save/unsave surface for a PhotoScroll post. Lists the viewer's default
 * collection plus locally-created collections, lets the viewer create a new
 * collection inline, and performs the actual persistence through:
 *   POST   /photoscroll/:postId/save
 *   DELETE /photoscroll/:postId/save
 *
 * Requirement refs: 5.6, 5.7
 */
export default function SaveToCollectionDialog({
  postId,
  open,
  onClose,
  onSaved,
}) {
  const { user } = useAuth();
  const { t } = useLanguage();

  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [newName, setNewName] = useState("");
  const [error, setError] = useState(null);
  const [gateOpen, setGateOpen] = useState(false);

  const [collections, setCollections] = useState(() =>
    loadCollections(user?.id, t("saved"))
  );

  const storageKey = useMemo(
    () => collectionsStorageKey(user?.id),
    [user?.id]
  );

  function persist(next) {
    setCollections(next);

    if (!storageKey) return;

    try {
      sessionStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // Storage failures never block the save flow.
    }
  }

  function addCollection() {
    const name = newName.trim().slice(0, 60);

    if (!name) return;

    persist([
      ...collections.filter((entry) => entry.id !== "default"),
      { id: crypto.randomUUID(), name, isDefault: false },
    ]);

    setNewName("");
  }

  async function handleSave() {
    if (!user) {
      setGateOpen(true);
      return;
    }

    setSaving(true);
    setError(null);

    try {
      await apiPost(`/photoscroll/${postId}/save`);

      setSaved(true);
      onSaved?.(true);
    } catch (err) {
      setError(err?.message || "Failed to save the post.");
    } finally {
      setSaving(false);
    }
  }

  async function handleUnsave() {
    setSaving(true);
    setError(null);

    try {
      await apiDelete(`/photoscroll/${postId}/save`);

      setSaved(false);
      onSaved?.(false);
    } catch (err) {
      setError(err?.message || "Failed to unsave the post.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Modal
        open={open}
        onClose={() => {
          setError(null);
          onClose?.();
        }}
        title={t("save")}
        className="save-collection-modal"
        closeLabel={t("clear")}
      >
        {saved ? (
          <div className="save-collection-saved" role="status">
            <BookmarkCheck size={26} />
            <p>{t("save")} ✓</p>

            <button
              type="button"
              className="em-button em-button-secondary"
              onClick={handleUnsave}
              disabled={saving}
              aria-label={t("unsave")}
            >
              {saving ? <Loader2 size={16} className="spin" /> : <BookmarkPlus size={16} />}
              {t("unsave")}
            </button>
          </div>
        ) : (
          <>
            <ul className="save-collection-list" aria-label={t("save")}>
              {collections.map((entry) => (
                <li key={entry.id}>
                  <button
                    type="button"
                    className="save-collection-option"
                    onClick={handleSave}
                    disabled={saving}
                    aria-label={`${t("save")}: ${entry.name}`}
                  >
                    <span>{entry.name}</span>
                    <Check size={16} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>

            <div className="save-collection-create">
              <input
                type="text"
                value={newName}
                placeholder={t("save")}
                maxLength={60}
                aria-label={`${t("save")} — ${t("createPost")}`}
                onChange={(event) => setNewName(event.target.value)}
              />
              <button
                type="button"
                className="em-button em-button-secondary"
                onClick={addCollection}
                aria-label={t("createPost")}
              >
                <FolderPlus size={16} />
                {t("createPost")}
              </button>
            </div>
          </>
        )}

        {error && (
          <p className="save-collection-error" role="alert">
            {error}
          </p>
        )}
      </Modal>

      <AuthGateDialog
        open={gateOpen}
        onClose={() => setGateOpen(false)}
        reason={`${t("save")} — ${t("signIn")}`}
        intendedAction={{ type: "photo_post_save", postId }}
      />
    </>
  );
}
