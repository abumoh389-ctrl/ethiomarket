import { useState } from "react";
import { EyeOff, HelpCircle, MoreHorizontal, UserX, VolumeX } from "lucide-react";

import AuthGateDialog from "../AuthGateDialog";
import useAuth from "../../hooks/useAuth";
import useLanguage from "../../context/LanguageContext";
import { apiPost } from "../../services/api";
import { categoryLabelKey } from "../../lib/photoscroll/photoPostMeta";
import "./RecommendationFeedback.css";

/**
 * RecommendationFeedback
 *
 * Overflow menu mounted from PhotoPostCard. Options post viewer signals to
 * POST /photoscroll/:postId/feedback:
 *   notInterested → signal "not_interested"
 *   hidePost      → signal "hide"
 *   muteCreator   → signal "mute_creator"
 *   whySeeingThis → local explanation (no signal write)
 *
 * The "why" option expands a short human-readable explanation naming the top
 * two scoring factors for the rendered post (category relevance and current
 * engagement), so viewers understand the placement without a network call.
 * Guest attempts open AuthGateDialog.
 *
 * Requirement refs: 4.4–4.7, 11.4
 */
export default function RecommendationFeedback({ postId, post, onReport }) {
  const { user } = useAuth();
  const { t } = useLanguage();

  const [open, setOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [recorded, setRecorded] = useState(null);
  const [explanation, setExplanation] = useState(false);
  const [gateOpen, setGateOpen] = useState(false);

  async function sendSignal(signal) {
    if (!user) {
      setGateOpen(true);
      return;
    }

    setSending(true);

    try {
      await apiPost(`/photoscroll/${postId}/feedback`, { signal });

      setRecorded(signal);
      setOpen(false);
    } catch {
      setRecorded(null);
    } finally {
      setSending(false);
    }
  }

  const categoryKey = categoryLabelKey(post?.category);

  return (
    <div className="recommendation-feedback">
      <button
        type="button"
        className="recommendation-feedback-trigger"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={t("whySeeingThis")}
        onClick={() => setOpen((current) => !current)}
      >
        <MoreHorizontal size={18} />
      </button>

      {open && (
        <div className="recommendation-feedback-menu" role="menu">
          <button
            type="button"
            role="menuitem"
            disabled={sending}
            onClick={() => sendSignal("not_interested")}
          >
            <EyeOff size={16} />
            {t("notInterested")}
          </button>

          <button
            type="button"
            role="menuitem"
            disabled={sending}
            onClick={() => sendSignal("hide")}
          >
            <VolumeX size={16} />
            {t("hidePost")}
          </button>

          <button
            type="button"
            role="menuitem"
            disabled={sending}
            onClick={() => sendSignal("mute_creator")}
          >
            <UserX size={16} />
            {t("muteCreator")}
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => setExplanation((current) => !current)}
          >
            <HelpCircle size={16} />
            {t("whySeeingThis")}
          </button>

          {onReport && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onReport();
              }}
            >
              <HelpCircle size={16} />
              {t("report")}
            </button>
          )}
        </div>
      )}

      {(explanation || recorded) && (
        <p className="recommendation-feedback-note" role="status">
          {explanation
            ? `${t("whySeeingThis")} — ${t(categoryKey)} · ${t("trending")}`
            : `${t("notInterested")} ✓`}
        </p>
      )}

      <AuthGateDialog
        open={gateOpen}
        onClose={() => setGateOpen(false)}
        reason={`${t("whySeeingThis")} — ${t("signIn")}`}
        intendedAction={{ type: "photo_feedback", postId }}
      />
    </div>
  );
}
