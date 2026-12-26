
import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import api from "../services/api.js";
import { useAuth } from "../context/AuthContext.jsx";

function ProblemDiscussions() {
  const { slug, discussionId } = useParams();
  const navigate = useNavigate();
  const { user, isAuthenticated } = useAuth();

  const [problem, setProblem] = useState(null);
  const [discussions, setDiscussions] = useState([]);
  const [comments, setComments] = useState([]);
  const [discussion, setDiscussion] = useState(null);

  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [commentContent, setCommentContent] = useState("");

  const [editingDiscussion, setEditingDiscussion] = useState(false);
  const [editingCommentId, setEditingCommentId] = useState(null);
  const [editContent, setEditContent] = useState("");

  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const isOwner = (author) =>
    Boolean(
      user &&
      author &&
      String(author._id) === String(user._id)
    );

  const fetchDiscussions = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const response = await api(
        `/discussions/problems/${slug}?page=${page}&limit=10`
      );

      setProblem(response.data.problem);
      setDiscussions(response.data.discussions);
      setTotalPages(
        response.data.pagination.totalPages || 1
      );
    } catch (err) {
      setError(err.message || "Unable to load discussions.");
    } finally {
      setLoading(false);
    }
  }, [slug, page]);

  const fetchDiscussion = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const [discussionResponse, commentsResponse] =
        await Promise.all([
          api(`/discussions/${discussionId}`),
          api(`/discussions/${discussionId}/comments?page=1&limit=50`),
        ]);

      setDiscussion(discussionResponse.data);
      setComments(commentsResponse.data.comments);
    } catch (err) {
      setError(err.message || "Unable to load this discussion.");
    } finally {
      setLoading(false);
    }
  }, [discussionId]);

  useEffect(() => {
    if (discussionId) {
      fetchDiscussion();
    } else if (slug) {
      fetchDiscussions();
    }
  }, [
    discussionId,
    slug,
    fetchDiscussion,
    fetchDiscussions,
  ]);

  const handleCreateDiscussion = async (event) => {
    event.preventDefault();

    try {
      setSubmitting(true);
      setError("");
      setNotice("");

      await api(`/discussions/problems/${slug}`, {
        method: "POST",
        body: JSON.stringify({ title, content }),
      });

      setTitle("");
      setContent("");
      setPage(1);
      setNotice("Discussion created successfully.");

      await fetchDiscussions();
    } catch (err) {
      setError(err.message || "Unable to create discussion.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateDiscussion = async () => {
    try {
      setSubmitting(true);
      setError("");

      await api(`/discussions/${discussionId}`, {
        method: "PATCH",
        body: JSON.stringify({
          title: title || discussion.title,
          content,
        }),
      });

      setEditingDiscussion(false);
      setNotice("Discussion updated successfully.");
      await fetchDiscussion();
    } catch (err) {
      setError(err.message || "Unable to update discussion.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteDiscussion = async () => {
    if (
      !window.confirm(
        "Delete this discussion and all its comments?"
      )
    ) {
      return;
    }

    try {
      await api(`/discussions/${discussionId}`, {
        method: "DELETE",
      });

      navigate(`/problems/${discussion.problem.slug}/discussions`);
    } catch (err) {
      setError(err.message || "Unable to delete discussion.");
    }
  };

  const handleCreateComment = async (event) => {
    event.preventDefault();

    try {
      setSubmitting(true);
      setError("");

      await api(`/discussions/${discussionId}/comments`, {
        method: "POST",
        body: JSON.stringify({ content: commentContent }),
      });

      setCommentContent("");
      await fetchDiscussion();
    } catch (err) {
      setError(err.message || "Unable to add comment.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateComment = async (commentId) => {
    try {
      await api(`/discussions/comments/${commentId}`, {
        method: "PATCH",
        body: JSON.stringify({ content: editContent }),
      });

      setEditingCommentId(null);
      setEditContent("");
      await fetchDiscussion();
    } catch (err) {
      setError(err.message || "Unable to update comment.");
    }
  };

  const handleDeleteComment = async (commentId) => {
    if (!window.confirm("Delete this comment?")) return;

    try {
      await api(`/discussions/comments/${commentId}`, {
        method: "DELETE",
      });

      await fetchDiscussion();
    } catch (err) {
      setError(err.message || "Unable to delete comment.");
    }
  };

  const formatDate = (date) =>
    new Date(date).toLocaleString("en-IN", {
      dateStyle: "medium",
      timeStyle: "short",
    });

  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center text-slate-400">
        Loading discussions...
      </div>
    );
  }

  return (
    <main className="min-h-screen bg-slate-950 px-4 py-8 text-white sm:px-6">
      <div className="mx-auto max-w-5xl">
        {error && (
          <div className="mb-5 rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">
            {error}
          </div>
        )}

        {notice && (
          <div className="mb-5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-300">
            {notice}
          </div>
        )}

        {!discussionId ? (
          <>
            <Link
              to={`/problems/${slug}`}
              className="text-sm text-blue-400 hover:text-blue-300"
            >
              ← Back to Problem
            </Link>

            <div className="mb-8 mt-5">
              <p className="text-sm text-slate-400">
                Problem discussions
              </p>

              <h1 className="mt-2 text-3xl font-bold">
                {problem?.title}
              </h1>

              <p className="mt-2 text-slate-400">
                Share approaches, ask questions, and learn from other developers.
              </p>
            </div>

            {isAuthenticated ? (
              <form
                onSubmit={handleCreateDiscussion}
                className="mb-8 space-y-4 rounded-xl border border-slate-800 bg-slate-900 p-5"
              >
                <h2 className="text-lg font-semibold">
                  Start a discussion
                </h2>

                <input
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  placeholder="Discussion title"
                  minLength={5}
                  maxLength={150}
                  required
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-4 py-3 outline-none focus:border-blue-500"
                />

                <textarea
                  value={content}
                  onChange={(event) => setContent(event.target.value)}
                  placeholder="Share your question or approach..."
                  minLength={10}
                  maxLength={10000}
                  rows={5}
                  required
                  className="w-full resize-y rounded-lg border border-slate-700 bg-slate-950 px-4 py-3 outline-none focus:border-blue-500"
                />

                <button
                  disabled={submitting}
                  className="rounded-lg bg-blue-600 px-5 py-2.5 font-medium hover:bg-blue-500 disabled:opacity-50"
                >
                  {submitting ? "Publishing..." : "Publish discussion"}
                </button>
              </form>
            ) : (
              <div className="mb-8 rounded-xl border border-slate-800 bg-slate-900 p-5 text-slate-300">
                <Link
                  to="/login"
                  className="font-medium text-blue-400 hover:underline"
                >
                  Log in
                </Link>{" "}
                to start a discussion.
              </div>
            )}

            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-xl font-semibold">
                Discussions
              </h2>
              <span className="text-sm text-slate-400">
                Page {page} of {totalPages}
              </span>
            </div>

            {discussions.length === 0 ? (
              <div className="rounded-xl border border-slate-800 bg-slate-900 p-8 text-center">
                <p className="text-lg font-medium">
                  No discussions yet
                </p>
                <p className="mt-2 text-sm text-slate-400">
                  Be the first to start a conversation about this problem.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {discussions.map((item) => (
                  <Link
                    key={item._id}
                    to={`/discussions/${item._id}`}
                    className="block rounded-xl border border-slate-800 bg-slate-900 p-5 transition hover:border-blue-500/60"
                  >
                    <h3 className="text-lg font-semibold text-white">
                      {item.title}
                    </h3>

                    <p className="mt-2 line-clamp-2 text-sm text-slate-400">
                      {item.content}
                    </p>

                    <div className="mt-4 flex flex-wrap items-center gap-4 text-xs text-slate-500">
                      <span>
                        {item.author?.fullName || item.author?.username || "User"}
                      </span>
                      <span>{formatDate(item.createdAt)}</span>
                      <span>{item.commentCount || 0} comments</span>
                    </div>
                  </Link>
                ))}
              </div>
            )}

            <div className="mt-6 flex justify-between">
              <button
                disabled={page <= 1}
                onClick={() => setPage((current) => current - 1)}
                className="rounded-lg border border-slate-700 px-4 py-2 text-sm disabled:opacity-30"
              >
                Previous
              </button>

              <button
                disabled={page >= totalPages}
                onClick={() => setPage((current) => current + 1)}
                className="rounded-lg border border-slate-700 px-4 py-2 text-sm disabled:opacity-30"
              >
                Next
              </button>
            </div>
          </>
        ) : (
          <>
            <Link
              to={`/problems/${discussion?.problem?.slug || ""}/discussions`}
              className="text-sm text-blue-400 hover:text-blue-300"
            >
              ← Back to discussions
            </Link>

            {discussion && (
              <>
                <div className="mt-6 rounded-xl border border-slate-800 bg-slate-900 p-6">
                  {editingDiscussion ? (
                    <div className="space-y-4">
                      <input
                        value={title}
                        onChange={(event) => setTitle(event.target.value)}
                        maxLength={150}
                        className="w-full rounded-lg border border-slate-700 bg-slate-950 px-4 py-3"
                      />

                      <textarea
                        value={content}
                        onChange={(event) => setContent(event.target.value)}
                        minLength={10}
                        maxLength={10000}
                        rows={7}
                        className="w-full rounded-lg border border-slate-700 bg-slate-950 px-4 py-3"
                      />

                      <div className="flex gap-3">
                        <button
                          onClick={handleUpdateDiscussion}
                          disabled={submitting}
                          className="rounded-lg bg-blue-600 px-4 py-2 text-sm"
                        >
                          Save changes
                        </button>

                        <button
                          onClick={() => setEditingDiscussion(false)}
                          className="rounded-lg border border-slate-700 px-4 py-2 text-sm"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <h1 className="text-2xl font-bold">
                        {discussion.title}
                      </h1>

                      <div className="mt-3 text-xs text-slate-500">
                        By{" "}
                        {discussion.author?.fullName ||
                          discussion.author?.username ||
                          "User"}{" "}
                        · {formatDate(discussion.createdAt)}
                      </div>

                      <p className="mt-6 whitespace-pre-wrap leading-7 text-slate-300">
                        {discussion.content}
                      </p>

                      {isOwner(discussion.author) && (
                        <div className="mt-6 flex gap-3 border-t border-slate-800 pt-4">
                          <button
                            onClick={() => {
                              setTitle(discussion.title);
                              setContent(discussion.content);
                              setEditingDiscussion(true);
                            }}
                            className="text-sm text-blue-400"
                          >
                            Edit
                          </button>

                          <button
                            onClick={handleDeleteDiscussion}
                            className="text-sm text-red-400"
                          >
                            Delete
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </div>

                <section className="mt-8">
                  <h2 className="mb-5 text-xl font-semibold">
                    Comments ({comments.length})
                  </h2>

                  {isAuthenticated ? (
                    <form
                      onSubmit={handleCreateComment}
                      className="mb-6 space-y-3 rounded-xl border border-slate-800 bg-slate-900 p-5"
                    >
                      <textarea
                        value={commentContent}
                        onChange={(event) =>
                          setCommentContent(event.target.value)
                        }
                        placeholder="Write a comment..."
                        maxLength={3000}
                        rows={3}
                        required
                        className="w-full rounded-lg border border-slate-700 bg-slate-950 px-4 py-3"
                      />

                      <button
                        disabled={submitting}
                        className="rounded-lg bg-blue-600 px-4 py-2 text-sm disabled:opacity-50"
                      >
                        Add comment
                      </button>
                    </form>
                  ) : (
                    <p className="mb-6 text-sm text-slate-400">
                      <Link to="/login" className="text-blue-400">
                        Log in
                      </Link>{" "}
                      to comment.
                    </p>
                  )}

                  <div className="space-y-4">
                    {comments.map((comment) => (
                      <article
                        key={comment._id}
                        className="rounded-xl border border-slate-800 bg-slate-900 p-5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <span className="text-sm font-medium">
                            {comment.author?.fullName ||
                              comment.author?.username ||
                              "User"}
                          </span>

                          <span className="text-xs text-slate-500">
                            {formatDate(comment.createdAt)}
                          </span>
                        </div>

                        {editingCommentId === comment._id ? (
                          <div className="mt-4 space-y-3">
                            <textarea
                              value={editContent}
                              onChange={(event) =>
                                setEditContent(event.target.value)
                              }
                              maxLength={3000}
                              rows={3}
                              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-4 py-3"
                            />

                            <div className="flex gap-3">
                              <button
                                onClick={() =>
                                  handleUpdateComment(comment._id)
                                }
                                className="text-sm text-blue-400"
                              >
                                Save
                              </button>

                              <button
                                onClick={() => setEditingCommentId(null)}
                                className="text-sm text-slate-400"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        ) : (
                          <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-300">
                            {comment.content}
                          </p>
                        )}

                        {isOwner(comment.author) &&
                          editingCommentId !== comment._id && (
                            <div className="mt-4 flex gap-4">
                              <button
                                onClick={() => {
                                  setEditingCommentId(comment._id);
                                  setEditContent(comment.content);
                                }}
                                className="text-xs text-blue-400"
                              >
                                Edit
                              </button>

                              <button
                                onClick={() =>
                                  handleDeleteComment(comment._id)
                                }
                                className="text-xs text-red-400"
                              >
                                Delete
                              </button>
                            </div>
                          )}
                      </article>
                    ))}

                    {comments.length === 0 && (
                      <p className="text-sm text-slate-500">
                        No comments yet. Start the conversation.
                      </p>
                    )}
                  </div>
                </section>
              </>
            )}
          </>
        )}
      </div>
    </main>
  );
}

export default ProblemDiscussions;
