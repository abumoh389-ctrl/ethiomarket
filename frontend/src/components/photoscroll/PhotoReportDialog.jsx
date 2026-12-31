import { useState } from "react";
import { CheckCircle2, Flag, Loader2 } from "lucide-react";

import Modal from "../Modal";
import AuthGateDialog from "../AuthGateDialog";
import useAuth from "../../hooks/useAuth";
import useLanguage from "../../context/LanguageContext";
import { apiPost } from "../../services/api";
import "./PhotoReportDialog.css";

const REPORT_REASONS = [
  { value: "spam", labelKey: "spam" },
  { value: "inappropriate", labelKey: "inappropriate" },
  { value: "misinformation", labelKey: "misinformation" },
  { value: "harassment", labelKey: "harassment" },
  { value: "copyright", labelKey: "copyright" },
];

/**
 * PhotoReportDialog
 *
 * Moderation intake for a PhotoScroll post: a radio group of translated
 * reasons submitting POST /photoscroll/:postId/report, followed by a
 * thank-you confirmation state. Guest attempts open AuthGateDialog.
 *
 * Requirement refs: 10.1, 10.2
 */
export default function PhotoReportDialog({ postId, open, onClose }) {
  const { user } = useAuth();
  const { t } = useLanguage();

  const [reason, setReason] = useState("spam");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState(null);
  const [gateOpen, setGateOpen] = useState(false);

  async function handleSubmit() {
    if (!user) {
      setGateOpen(true);
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      await apiPost(`/photoscroll/${postId}/report`, { reason });

      setSubmitted(true);
    } catch (err) {
      setError(err?.message || "Failed to submit the report.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <Modal
        open={open}
        onClose={() => {
          setSubmitted(false);
          setError(null);
          onClose?.();
        }}
        title={t("report")}
        className="photo-report-modal"
        closeLabel={t("clear")}
      >
        {submitted ? (
          <div className="photo-report-thanks" role="status">
            <CheckCircle2 size={28} />
            <p>{t("submitReport")} ✓</p>
            <p className="photo-report-thanks-note">
              {t("reportReason")}: {t(REPORT_REASONS.find((entry) => entry.value === reason)?.labelKey || "other")}
            </p>
          </div>
        ) : (
          <fieldset className="photo-report-reasons">
            <legend>{t("reportReason")}</legend>

            {REPORT_REASONS.map((entry) => (
              <label key={entry.value} className="photo-report-reason">
                <input
                  type="radio"
                  name={`photo-report-reason-${postId}`}
                  value={entry.value}
                  checked={reason === entry.value}
                  onChange={() => setReason(entry.value)}
                />
                <span>{t(entry.labelKey)}</span>
              </label>
            ))}
          </fieldset>
        )}

        {!submitted && (
          <>
            {error && (
              <p className="photo-report-error" role="alert">
                {error}
              </p>
            )}

            <button
              type="button"
              className="em-button em-button-primary photo-report-submit"
              onClick={handleSubmit}
              disabled={submitting}
              aria-label={t("submitReport")}
            >
              {submitting ? <Loader2 size={18} className="spin" /> : <Flag size={18} />}
              {t("submitReport")}
            </button>
          </>
        )}
      </Modal>

      <AuthGateDialog
        open={gateOpen}
        onClose={() => setGateOpen(false)}
        reason={`${t("report")} — ${t("signIn")}`}
        intendedAction={{ type: "photo_post_report", postId }}
      />
    </>
  );
}
