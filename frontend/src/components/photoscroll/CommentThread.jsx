import { useCallback, useEffect, useRef, useState } from "react";
import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime";
import { Loader2, MessageSquare, Send, Trash2 } from "lucide-react";

import ProfileAvatar from "../ProfileAvatar";
import AuthGateDialog from "../AuthGateDialog";
import useAuth from "../../hooks/useAuth";
import useLanguage from "../../context/LanguageContext";
import { apiDelete, apiGetPublic, apiPost } from "../../services/api";
import "./CommentThread.css";

dayjs.extend(relativeTime);

const COMMENT_PAGE_LIMIT = 20;
const MAX_COMMENT_LENGTH = 1000;

/**
 * CommentThread
 *
 * Paginated comment list for a PhotoScroll post with one-level replies:
 *   GET    /photoscroll/:postId/comments?limit=&cursor=   (anonymous-safe)
 *   POST   /photoscroll/:postId/comments  { body }        (authenticated)
 *   POST   /photoscroll/:postId/comments  { body, parent_id }
 *   DELETE /photoscroll/comments/:commentId                (own comments)
 *
 * Top-level pages come from the cursor endpoint; replies posted through the
 * inline composer are appended under their parent comment so the thread reads
 * correctly without a dedicated reply-list endpoint. Guests are routed to
 * AuthGateDialog for posting.
 *
 * Requirement refs: 5.3, 5.4, 5.11
 */
export default function CommentThread({ postId }) {
  const { user } = useAuth();
  const { t } = useLanguage();

  const [comments, setComments] = useState([]);
  const [repliesByParent, setRepliesByParent] = useState({});
  const [replyTarget, setReplyTarget] = useState(null);
  const [replyBody, setReplyBody] = useState("");
  const [body, setBody] = useState("");
  const [loading, setLoading] = useState(false);
  const [posting, setPosting] = useState(false);
  const [error, setError] = useState(null);
  const [hasMore, setHasMore] = useState(false);
  const [migrationPending, setMigrationPending] = useState(false);
  const [gateOpen, setGateOpen] = useState(false);

  const cursorRef = useRef(null);
  const requestSeqRef = useRef(0);

  const fetchPage = useCallback(
    async (cursor, replace) => {
      const requestSeq = ++requestSeqRef.current;

      setLoading(true);
      setError(null);

      try {
        const query = new URLSearchParams({
          limit: String(COMMENT_PAGE_LIMIT),
        });

        if (cursor) query.set("cursor", cursor);

        const result = await apiGetPublic(
          `/photoscroll/${postId}/comments?${query.toString()}`
        );

        if (requestSeq !== requestSeqRef.current) return;

        const page = Array.isArray(result?.data) ? result.data : [];

        setMigrationPending(Boolean(result?.migrationPending));

        const nextCursor = result?.nextCursor || null;

        setComments((current) =>
          replace
            ? page
            : [
                ...current,
                ...page.filter(
                  (item) => !current.some((existing) => existing.id === item.id)
                ),
              ]
        );

        cursorRef.current = nextCursor;
        setHasMore(Boolean(nextCursor));
      } catch (err) {
        if (requestSeq !== requestSeqRef.current) return;

        setError(err?.message || "Failed to load comments.");
      } finally {
        if (requestSeq === requestSeqRef.current) {
          setLoading(false);
        }
      }
    },
    [postId]
  );

  useEffect(() => {
    if (!postId) return undefined;

    cursorRef.current = null;
    setComments([]);
    setRepliesByParent({});
    fetchPage(null, true);

    return undefined;
  }, [postId, fetchPage]);

  function ownComment(comment) {
    if (!user) return false;

    return (
      comment?.author?.id === user.id || comment?.author_id === user.id
    );
  }

  async function submitBody(text, parentId) {
    const trimmed = String(text || "").trim();

    if (!trimmed) return false;

    if (!user) {
      setGateOpen(true);
      return false;
    }

    setPosting(true);
    setError(null);

    try {
      const result = await apiPost(`/photoscroll/${postId}/comments`, {
        body: trimmed.slice(0, MAX_COMMENT_LENGTH),
        parent_id: parentId || null,
      });

      const created = result?.data ?? null;

      if (created) {
        if (parentId) {
          setRepliesByParent((current) => ({
            ...current,
            [parentId]: [
              ...(current[parentId] || []),
              {
                ...created,
                author: created.author || { id: user.id, full_name: "" },
              },
            ],
          }));

          setComments((current) =>
            current.map((item) =>
              item.id === parentId
                ? { ...item, replyCount: (item.replyCount || 0) + 1 }
                : item
            )
          );
        } else {
          setComments((current) => [
            { ...created, author: created.author || { id: user.id, full_name: "" }, replyCount: created.replyCount || 0 },
            ...current,
          ]);
        }
      }

      return true;
    } catch (err) {
      setError(err?.message || "Failed to post the comment.");
      return false;
    } finally {
      setPosting(false);
    }
  }

  async function deleteComment(commentId, parentId) {
    setPosting(true);
    setError(null);

    try {
      await apiDelete(`/photoscroll/comments/${commentId}`);

      if (parentId) {
        setRepliesByParent((current) => ({
          ...current,
          [parentId]: (current[parentId] || []).filter(
            (entry) => entry.id !== commentId
          ),
        }));

        setComments((current) =>
          current.map((item) =>
            item.id === parentId
              ? { ...item, replyCount: Math.max(0, (item.replyCount || 1) - 1) }
              : item
          )
        );
      } else {
        setComments((current) => current.filter((item) => item.id !== commentId));
      }
    } catch (err) {
      setError(err?.message || "Failed to delete the comment.");
    } finally {
      setPosting(false);
    }
  }

  return (
    <section className="comment-thread" aria-label={t("comments")}>
      <header className="comment-thread-header">
        <MessageSquare size={16} aria-hidden="true" />
        <h3>{t("comments")}</h3>
      </header>

      <form
        className="comment-thread-composer"
        onSubmit={async (event) => {
          event.preventDefault();

          const sent = await submitBody(body, null);

          if (sent) setBody("");
        }}
      >
        <textarea
          value={body}
          maxLength={MAX_COMMENT_LENGTH}
          placeholder={t("addComment")}
          aria-label={t("addComment")}
          onChange={(event) => setBody(event.target.value)}
        />
        <button
          type="submit"
          className="em-button em-button-primary"
          disabled={posting || !body.trim()}
          aria-label={t("comment")}
        >
          {posting ? <Loader2 size={16} className="spin" /> : <Send size={16} />}
          {t("comment")}
        </button>
      </form>

      {error && (
        <p className="comment-thread-error" role="alert">
          {error}
        </p>
      )}

      {migrationPending && (
        <p className="comment-thread-pending" role="status">
          {t("noPostsYet")} — migration pending
        </p>
      )}

      {loading && comments.length === 0 && (
        <p className="comment-thread-hint" role="status">
          …
        </p>
      )}

      {!loading && !migrationPending && comments.length === 0 && !error && (
        <p className="comment-thread-hint">{t("noPostsYet")}</p>
      )}

      <ul className="comment-thread-list">
        {comments.map((comment) => {
          const replies = repliesByParent[comment.id] || [];

          return (
            <li key={comment.id} className="comment-thread-item">
              <article className="comment-thread-comment">
                <ProfileAvatar
                  name={comment.author?.full_name || comment.author?.username}
                  avatarPath={comment.author?.avatar_path}
                />

                <div className="comment-thread-body">
                  <header>
                    <strong>
                      {comment.author?.full_name ||
                        comment.author?.username ||
                        comment.author_id}
                    </strong>
                    <time dateTime={comment.created_at}>
                      {dayjs(comment.created_at).fromNow()}
                    </time>
                  </header>

                  <p>{comment.body}</p>

                  <footer>
                    <button
                      type="button"
                      onClick={() => {
                        setReplyTarget(
                          replyTarget === comment.id ? null : comment.id
                        );
                        setReplyBody("");
                      }}
                      aria-label={`${t("reply")} ${comment.id}`}
                    >
                      {t("reply")}
                    </button>

                    {ownComment(comment) && (
                      <button
                        type="button"
                        onClick={() => deleteComment(comment.id, null)}
                        aria-label={`${t("deletePost")} ${comment.id}`}
                      >
                        <Trash2 size={14} />
                      </button>
                    )}

                    {(comment.replyCount || 0) > 0 && (
                      <span className="comment-thread-reply-count">
                        {t("replies")}: {(comment.replyCount || 0) + replies.length}
                      </span>
                    )}
                  </footer>
                </div>
              </article>

              {replies.length > 0 && (
                <ul className="comment-thread-replies">
                  {replies.map((reply) => (
                    <li key={reply.id} className="comment-thread-reply">
                      <ProfileAvatar
                        name={reply.author?.full_name || reply.author?.username}
                        avatarPath={reply.author?.avatar_path}
                      />
                      <div className="comment-thread-body">
                        <header>
                          <strong>
                            {reply.author?.full_name ||
                              reply.author?.username ||
                              reply.author_id}
                          </strong>
                          <time dateTime={reply.created_at}>
                            {dayjs(reply.created_at).fromNow()}
                          </time>
                        </header>
                        <p>{reply.body}</p>
                      </div>
                      {ownComment(reply) && (
                        <button
                          type="button"
                          onClick={() => deleteComment(reply.id, comment.id)}
                          aria-label={`${t("deletePost")} ${reply.id}`}
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}

              {replyTarget === comment.id && (
                <form
                  className="comment-thread-composer compact"
                  onSubmit={async (event) => {
                    event.preventDefault();

                    const sent = await submitBody(replyBody, comment.id);

                    if (sent) {
                      setReplyBody("");
                      setReplyTarget(null);
                    }
                  }}
                >
                  <textarea
                    value={replyBody}
                    maxLength={MAX_COMMENT_LENGTH}
                    placeholder={t("reply")}
                    aria-label={t("reply")}
                    onChange={(event) => setReplyBody(event.target.value)}
                  />
                  <button
                    type="submit"
                    className="em-button em-button-secondary"
                    disabled={posting || !replyBody.trim()}
                    aria-label={t("reply")}
                  >
                    <Send size={16} />
                    {t("reply")}
                  </button>
                </form>
              )}
            </li>
          );
        })}
      </ul>

      {hasMore && (
        <button
          type="button"
          className="comment-thread-more"
          onClick={() => fetchPage(cursorRef.current, false)}
          disabled={loading}
        >
          {loading ? "…" : t("loadMore")}
        </button>
      )}

      <AuthGateDialog
        open={gateOpen}
        onClose={() => setGateOpen(false)}
        reason={`${t("comment")} — ${t("signIn")}`}
        intendedAction={{ type: "photo_comment", postId }}
      />
    </section>
  );
}
