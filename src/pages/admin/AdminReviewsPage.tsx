import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, RefreshCw, Star, X } from 'lucide-react';
import { adminApi } from '../../api/client';
import type { Review, ReviewStatus } from '../../shared/types';
import { useAdmin } from './AdminContext';

const BADGE: Record<ReviewStatus, string> = {
  Pending: 'bg-mango text-ink',
  Approved: 'bg-palm/15 text-palm',
  Rejected: 'bg-hibiscus/12 text-hibiscus',
};

export function AdminReviewsPage() {
  const { toast, handleAuthError } = useAdmin();
  const [reviews, setReviews] = useState<Review[]>([]);
  const [editingText, setEditingText] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);

  const loadReviews = useCallback(async () => {
    try {
      const res = await adminApi.getReviews();
      if (res.data) {
        setReviews(res.data);
        const texts: Record<string, string> = {};
        res.data.forEach((r) => {
          texts[r.ReviewID] = r.Text;
        });
        setEditingText(texts);
      }
    } catch (err) {
      if (!handleAuthError(err)) {
        toast('Could not load reviews.', 'error');
      }
    } finally {
      setLoading(false);
    }
  }, [handleAuthError, toast]);

  useEffect(() => {
    void loadReviews();
  }, [loadReviews]);

  const approvedReviews = useMemo(
    () => reviews.filter((r) => r.Status === 'Approved'),
    [reviews],
  );
  const avgApproved =
    approvedReviews.length > 0
      ? (
          approvedReviews.reduce((sum, r) => sum + r.Rating, 0) / approvedReviews.length
        ).toFixed(1)
      : '—';

  const updateReview = async (rev: Review, status: ReviewStatus) => {
    const updatedText = (editingText[rev.ReviewID] ?? rev.Text).trim();
    const prev = reviews;
    setReviews((list) =>
      list.map((r) =>
        r.ReviewID === rev.ReviewID ? { ...r, Status: status, Text: updatedText } : r,
      ),
    );
    try {
      await adminApi.updateReview(rev.ReviewID, { Status: status, Text: updatedText });
      toast(
        status === 'Approved'
          ? 'Review approved and published to the website.'
          : `Review marked ${status}.`,
        'success',
      );
    } catch (err) {
      setReviews(prev);
      if (!handleAuthError(err)) {
        toast(err instanceof Error ? err.message : 'Update failed.', 'error');
      }
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display font-extrabold text-2xl text-kokum">Guest Reviews</h1>
          <p className="text-xs text-ink/65">
            Pending reviews appear first. Fix minor typos inline before approving.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-white border border-kokum/12 px-4 py-2 text-xs font-semibold text-kokum flex items-center gap-1.5 tabular-nums">
            <Star className="w-4 h-4 fill-mango text-mango" />
            <span>Approved Avg: {avgApproved}</span>
            <span className="text-ink/50">({approvedReviews.length})</span>
          </div>
          <button
            type="button"
            onClick={() => void loadReviews()}
            className="min-h-[44px] min-w-[44px] md:min-h-[40px] md:min-w-0 px-3 rounded-xl bg-white border border-kokum/15 inline-flex items-center justify-center cursor-pointer"
            aria-label="Refresh reviews"
          >
            <RefreshCw className="w-4 h-4 text-kokum" />
          </button>
        </div>
      </div>

      {loading ? (
        <div className="h-56 rounded-2xl bg-white animate-pulse" />
      ) : reviews.length === 0 ? (
        <div className="rounded-2xl bg-white p-10 text-center text-sm text-ink/65">
          No guest reviews submitted yet.
        </div>
      ) : (
        <div className="space-y-4">
          {reviews.map((rev) => (
            <div
              key={rev.ReviewID}
              className={`rounded-2xl bg-white border p-5 space-y-3 ${
                rev.Status === 'Pending' ? 'border-mango shadow-sm' : 'border-kokum/10'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="font-display font-bold text-kokum">{rev.Name}</span>
                  <span className="text-xs text-ink/65">
                    {rev.City} · {rev.StayMonth}
                  </span>
                  <span className="inline-flex items-center gap-0.5 text-xs font-bold text-kokum tabular-nums">
                    <Star className="w-3.5 h-3.5 fill-mango text-mango" />
                    {rev.Rating}/5
                  </span>
                </div>
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${BADGE[rev.Status]}`}>
                  {rev.Status}
                </span>
              </div>

              <textarea
                rows={2}
                aria-label={`Review text by ${rev.Name}`}
                value={editingText[rev.ReviewID] ?? rev.Text}
                onChange={(e) =>
                  setEditingText((prev) => ({ ...prev, [rev.ReviewID]: e.target.value }))
                }
                className="w-full rounded-xl border border-kokum/15 bg-cream/40 p-3 text-base md:text-sm"
              />

              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-mono text-ink/50">{rev.ReviewID}</span>
                <div className="grid grid-cols-2 sm:flex gap-2 w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={() => void updateReview(rev, 'Approved')}
                    className="min-h-[44px] md:min-h-[40px] px-4 rounded-xl bg-palm text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Check className="w-4 h-4" /> Approve
                  </button>
                  <button
                    type="button"
                    onClick={() => void updateReview(rev, 'Rejected')}
                    className="min-h-[44px] md:min-h-[40px] px-4 rounded-xl bg-hibiscus/12 text-hibiscus text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer hover:bg-hibiscus hover:text-white"
                  >
                    <X className="w-4 h-4" /> Reject
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
