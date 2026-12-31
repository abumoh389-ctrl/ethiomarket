import { useCallback, useState } from "react";
import { Camera, Plus } from "lucide-react";

import {
  FeedPanel,
  PhotoComposer,
  PhotoFrameObjects,
} from "../../components/photoscroll";
import useLanguage from "../../context/LanguageContext";
import "./PhotoScrollPage.css";

/**
 * PhotoScrollPage — /photoscroll
 *
 * PhotoScroll feed surface:
 *   - PhotoFrameObjects background layer (subtle, pointer-events none,
 *     z-index 0) behind the feed content;
 *   - FeedPanel with the six feed-type tabs kept sticky at the top of the
 *     viewport so switching feeds never scrolls the viewer away;
 *   - floating action button opening PhotoComposer in a modal; guests get
 *     the AuthGateDialog rendered by the composer itself;
 *   - mobile: full-width feed with bottom padding so the FAB and tab bar
 *     stay reachable; desktop: centered max-width 680px column.
 *
 * Requirement refs: 3.1, 11.1, 12.1–12.4
 */
export default function PhotoScrollPage() {
  const { t } = useLanguage();

  const [feedType, setFeedType] = useState("foryou");
  const [composerOpen, setComposerOpen] = useState(false);
  const [feedNonce, setFeedNonce] = useState(0);

  const handleSelect = useCallback((nextType) => {
    setFeedType(nextType);
  }, []);

  const handleComposerSuccess = useCallback(() => {
    // Reload the first feed page so the fresh post appears at the top.
    setFeedNonce((nonce) => nonce + 1);
  }, []);

  return (
    <main className="photo-scroll-page">
      <PhotoFrameObjects intensity="subtle" />

      <div className="photo-scroll-content">
        <header className="photo-scroll-header">
          <h1>
            <Camera size={22} aria-hidden="true" />
            {t("photoScroll")}
          </h1>
          <p>{t("discoverContent")}</p>
        </header>

        <FeedPanel
          key={feedNonce}
          feedType={feedType}
          onSelect={handleSelect}
        />
      </div>

      <button
        type="button"
        className="photo-scroll-fab"
        aria-label={`${t("createPost")} — ${t("photoScroll")}`}
        onClick={() => setComposerOpen(true)}
      >
        <Plus size={22} aria-hidden="true" />
        <span>{t("createPost")}</span>
      </button>

      <PhotoComposer
        open={composerOpen}
        onClose={() => setComposerOpen(false)}
        onSuccess={handleComposerSuccess}
      />
    </main>
  );
}
