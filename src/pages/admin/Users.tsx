import { BadgeCheck, Ban, Eraser, HeartOff, Search, X, Zap } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Avatar } from '../../components/Avatar';
import { GradientButton } from '../../components/GradientButton';
import { VerifiedBadge } from '../../components/VerifiedBadge';
import { useToast } from '../../hooks/useToast';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';
import type { AdminUserSearchResult } from '../../lib/types';

type PendingUserAction =
  | { type: 'ban'; user: AdminUserSearchResult; ban: boolean }
  | { type: 'verify'; user: AdminUserSearchResult; verify: boolean }
  | { type: 'remove_xp'; user: AdminUserSearchResult }
  | { type: 'clear_profile'; user: AdminUserSearchResult }
  | { type: 'remove_dating'; user: AdminUserSearchResult };

function getAdminActionError(err: unknown): string {
  const msg =
    err && typeof err === 'object' && 'message' in err
      ? String((err as { message: unknown }).message).toLowerCase()
      : '';
  if (msg.includes('cannot_ban_admin')) return "You can't ban an admin";
  return 'Could not complete moderation action right now.';
}

export function AdminUsers() {
  const { showToast } = useToast();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<AdminUserSearchResult[]>([]);
  const [loading, setLoading] = useState(false);

  const [pending, setPending] = useState<PendingUserAction | null>(null);
  const [note, setNote] = useState('');
  const [xpAmount, setXpAmount] = useState('50');
  const [busy, setBusy] = useState(false);

  const runSearch = useCallback(
    async (q: string) => {
      if (!isSupabaseConfigured) return;
      setLoading(true);
      try {
        const { data, error } = await supabase.rpc('admin_find_user', { q: q.trim() });
        if (error) throw error;
        const rows = (Array.isArray(data) ? data : []) as Array<Record<string, unknown>>;
        setResults(
          rows.map((u) => ({
            id: String(u.id ?? ''),
            username: String(u.username ?? ''),
            display_name: String(u.display_name ?? ''),
            avatar_url: u.avatar_url ? String(u.avatar_url) : null,
            county: u.county ? String(u.county) : null,
            xp: Number(u.xp ?? 0),
            is_verified: Boolean(u.is_verified),
            is_banned: Boolean(u.is_banned),
            is_private: Boolean(u.is_private),
            bio: u.bio ? String(u.bio) : null,
            custom_title: u.custom_title ? String(u.custom_title) : null,
            created_at: String(u.created_at ?? new Date().toISOString()),
          }))
        );
      } catch {
        showToast('Could not search users.', 'error');
      } finally {
        setLoading(false);
      }
    },
    [showToast]
  );

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void runSearch(query);
    }, 280);
    return () => window.clearTimeout(timer);
  }, [query, runSearch]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void runSearch(query);
  };

  const openModal = (action: PendingUserAction) => {
    setNote('');
    setXpAmount('50');
    setPending(action);
  };

  const handleConfirm = async () => {
    if (!pending || busy) return;
    setBusy(true);
    try {
      const cleanNote = note.trim() || null;
      if (pending.type === 'verify') {
        const { error } = await supabase.rpc('admin_set_verified', {
          uid: pending.user.id,
          v: pending.verify,
        });
        if (error) throw error;
        showToast(pending.verify ? 'User verified ✓' : 'Verification removed', 'success');
      } else if (pending.type === 'ban') {
        const { error } = await supabase.rpc('admin_ban_user', {
          uid: pending.user.id,
          ban: pending.ban,
          note: cleanNote,
        });
        if (error) throw error;
        showToast(pending.ban ? 'User banned 🚫' : 'User unbanned', 'success');
      } else if (pending.type === 'remove_xp') {
        const amt = Math.max(1, parseInt(xpAmount, 10) || 50);
        const { error } = await supabase.rpc('admin_remove_xp', {
          uid: pending.user.id,
          amount: amt,
          note: cleanNote,
        });
        if (error) throw error;
        showToast(`Removed ${amt} XP`, 'success');
      } else if (pending.type === 'clear_profile') {
        const { error } = await supabase.rpc('admin_clear_profile', {
          uid: pending.user.id,
          note: cleanNote,
        });
        if (error) throw error;
        showToast('Profile bio & photo cleared', 'success');
      } else if (pending.type === 'remove_dating') {
        const { error } = await supabase.rpc('admin_remove_dating', {
          uid: pending.user.id,
          note: cleanNote,
        });
        if (error) throw error;
        showToast('Dating profile removed', 'success');
      }
      setPending(null);
      await runSearch(query);
    } catch (err) {
      showToast(getAdminActionError(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <form
        onSubmit={handleSubmit}
        className="flex items-center rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#15151F] px-3.5 focus-within:border-[#EC4899]"
      >
        <Search size={16} className="shrink-0 text-[#76768C]" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search @username or name…"
          aria-label="Search users"
          className="w-full min-h-[44px] bg-transparent px-2.5 text-sm text-[#111118] dark:text-[#F5F5FA] placeholder:text-[#76768C] focus:outline-none"
        />
      </form>

      {loading ? (
        <div className="space-y-2.5">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-24 animate-pulse rounded-2xl bg-black/8 dark:bg-white/8" />
          ))}
        </div>
      ) : results.length === 0 ? (
        <div className="rounded-2xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-8 text-center text-sm text-[#76768C] dark:text-[#9898B0]">
          No users matched your search.
        </div>
      ) : (
        <div className="space-y-3">
          {results.map((u) => (
            <div
              key={u.id}
              className="rounded-2xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-3.5 space-y-3"
            >
              <Link to={`/profile/${u.id}`} className="flex items-center gap-3">
                <Avatar src={u.avatar_url} name={u.display_name || u.username} size="md" />
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1 truncate text-sm font-bold">
                    <span className="truncate">{u.display_name}</span>
                    {u.is_verified && <VerifiedBadge size={13} />}
                    {u.is_banned && (
                      <span className="ml-1 rounded bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-bold text-rose-500">
                        Banned
                      </span>
                    )}
                    {u.is_private && (
                      <span className="ml-1 text-[11px]" title="Private account">
                        🔒
                      </span>
                    )}
                  </p>
                  <p className="truncate text-xs text-[#76768C] dark:text-[#9898B0]">
                    @{u.username} · {u.xp} XP{u.county ? ` · ${u.county}` : ''}
                  </p>
                </div>
              </Link>

              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => openModal({ type: 'verify', user: u, verify: !u.is_verified })}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-sky-500/30 bg-sky-500/10 px-2.5 text-[11px] font-bold text-sky-500 cursor-pointer"
                >
                  <BadgeCheck size={12} />
                  <span>{u.is_verified ? 'Unverify' : 'Verify'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => openModal({ type: 'ban', user: u, ban: !u.is_banned })}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-rose-500/30 bg-rose-500/10 px-2.5 text-[11px] font-bold text-rose-500 cursor-pointer"
                >
                  <Ban size={12} />
                  <span>{u.is_banned ? 'Unban' : 'Ban'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => openModal({ type: 'remove_xp', user: u })}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-amber-500/30 bg-amber-500/10 px-2.5 text-[11px] font-bold text-amber-500 cursor-pointer"
                >
                  <Zap size={12} />
                  <span>Remove XP</span>
                </button>

                <button
                  type="button"
                  onClick={() => openModal({ type: 'clear_profile', user: u })}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-black/10 dark:border-white/12 px-2.5 text-[11px] font-bold cursor-pointer"
                >
                  <Eraser size={12} />
                  <span>Clear bio &amp; photo</span>
                </button>

                <button
                  type="button"
                  onClick={() => openModal({ type: 'remove_dating', user: u })}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-pink-500/30 bg-pink-500/10 px-2.5 text-[11px] font-bold text-pink-500 cursor-pointer"
                >
                  <HeartOff size={12} />
                  <span>Remove dating</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {pending && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => !busy && setPending(null)}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[380px] rounded-3xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold">
                {pending.type === 'verify'
                  ? `${pending.verify ? 'Verify' : 'Unverify'} @${pending.user.username}?`
                  : pending.type === 'ban'
                  ? `${pending.ban ? 'Ban' : 'Unban'} @${pending.user.username}?`
                  : pending.type === 'remove_xp'
                  ? `Remove XP from @${pending.user.username}`
                  : pending.type === 'clear_profile'
                  ? `Clear profile of @${pending.user.username}?`
                  : `Remove dating profile of @${pending.user.username}?`}
              </h3>
              <button
                type="button"
                onClick={() => !busy && setPending(null)}
                className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10"
              >
                <X size={18} />
              </button>
            </div>

            {pending.type === 'remove_xp' && (
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#76768C] dark:text-[#9898B0]">
                  XP amount to deduct
                </label>
                <input
                  type="number"
                  min={1}
                  max={10000}
                  value={xpAmount}
                  onChange={(e) => setXpAmount(e.target.value)}
                  className="w-full min-h-[44px] rounded-2xl border border-black/10 dark:border-white/12 bg-[#F6F6FA] dark:bg-[#0B0B12] px-4 text-sm focus:border-[#EC4899] focus:outline-none"
                />
              </div>
            )}

            {pending.type !== 'verify' && (
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#76768C] dark:text-[#9898B0]">
                  Moderator note (optional)
                </label>
                <textarea
                  rows={3}
                  maxLength={240}
                  placeholder="Reason for moderation log..."
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  className="w-full rounded-2xl border border-black/10 dark:border-white/12 bg-[#F6F6FA] dark:bg-[#0B0B12] p-3 text-sm focus:border-[#EC4899] focus:outline-none resize-none"
                />
              </div>
            )}

            <div className="flex gap-2.5">
              <GradientButton variant="secondary" onClick={() => setPending(null)}>
                Cancel
              </GradientButton>
              <GradientButton loading={busy} onClick={handleConfirm}>
                Confirm
              </GradientButton>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
