import { ArrowLeft, Search as SearchIcon, UserCheck, UserPlus, X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Avatar } from '../components/Avatar';
import { MobileShell } from '../components/MobileShell';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { PersonSummary } from '../lib/types';

export function Search() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { showToast } = useToast();

  const [query, setQuery] = useState('');
  const [people, setPeople] = useState<PersonSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadPeople = useCallback(
    async (searchText: string) => {
      if (!user || !isSupabaseConfigured) {
        setLoading(false);
        return;
      }

      setLoading(true);
      setError(null);
      try {
        const [{ data: followRows }, { data: blockRows }] = await Promise.all([
          supabase.from('follows').select('following_id').eq('follower_id', user.id),
          supabase.from('blocks').select('blocked_id').eq('blocker_id', user.id),
        ]);

        const followingSet = new Set((followRows ?? []).map((r) => String(r.following_id)));
        const blockedSet = new Set((blockRows ?? []).map((r) => String(r.blocked_id)));

        const clean = searchText.trim();

        if (clean.length > 0) {
          const escaped = clean.replace(/[%_]/g, '');
          const { data, error: searchErr } = await supabase
            .from('profiles')
            .select('id, username, display_name, avatar_url, county')
            .or(`username.ilike.%${escaped}%,display_name.ilike.%${escaped}%`)
            .neq('id', user.id)
            .limit(25);

          if (searchErr) throw searchErr;

          const rows = ((data ?? []) as PersonSummary[])
            .filter((p) => !blockedSet.has(p.id))
            .map((p) => ({
              ...p,
              i_follow: followingSet.has(p.id),
            }));

          setPeople(rows);
        } else {
          // Suggested people: latest 10 members I do not follow
          const { data, error: sugErr } = await supabase
            .from('profiles')
            .select('id, username, display_name, avatar_url, county, created_at')
            .neq('id', user.id)
            .order('created_at', { ascending: false })
            .limit(40);

          if (sugErr) throw sugErr;

          const suggested = ((data ?? []) as PersonSummary[])
            .filter((p) => !blockedSet.has(p.id) && !followingSet.has(p.id))
            .slice(0, 10)
            .map((p) => ({ ...p, i_follow: false }));

          setPeople(suggested);
        }
      } catch {
        setError('Could not load people right now. Try again in a moment.');
      } finally {
        setLoading(false);
      }
    },
    [user]
  );

  useEffect(() => {
    const timer = window.setTimeout(() => {
      loadPeople(query);
    }, query.trim() ? 300 : 0);

    return () => window.clearTimeout(timer);
  }, [loadPeople, query]);

  const handleToggleFollow = async (target: PersonSummary) => {
    if (!user || !isSupabaseConfigured) return;

    const nextFollow = !target.i_follow;
    setPeople((prev) =>
      prev.map((p) => (p.id === target.id ? { ...p, i_follow: nextFollow } : p))
    );

    try {
      if (nextFollow) {
        const { error: insErr } = await supabase
          .from('follows')
          .insert({ follower_id: user.id, following_id: target.id });
        if (insErr) throw insErr;
      } else {
        const { error: delErr } = await supabase
          .from('follows')
          .delete()
          .eq('follower_id', user.id)
          .eq('following_id', target.id);
        if (delErr) throw delErr;
      }
    } catch {
      setPeople((prev) =>
        prev.map((p) => (p.id === target.id ? { ...p, i_follow: target.i_follow } : p))
      );
      showToast('Could not update follow status right now.', 'error');
    }
  };

  return (
    <MobileShell>
      <div className="flex flex-1 flex-col px-4 pt-4 pb-8">
        {/* Top Search Bar */}
        <header className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => navigate(-1)}
            aria-label="Go back"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#525266] dark:text-[#B4B4C7] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <ArrowLeft size={20} />
          </button>

          <div className="relative flex flex-1 items-center rounded-full border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] px-3.5 focus-within:border-[#EC4899]">
            <SearchIcon size={17} className="shrink-0 text-[#76768C]" />
            <input
              type="search"
              autoFocus
              placeholder="Search friends by name or @username..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="w-full min-h-[44px] bg-transparent px-2.5 text-sm text-[#111118] dark:text-[#F5F5FA] placeholder:text-[#76768C] focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="flex h-8 w-8 items-center justify-center rounded-full text-[#76768C] hover:text-white"
              >
                <X size={15} />
              </button>
            )}
          </div>
        </header>

        <main className="mt-5 flex-1 space-y-3">
          <h1 className="px-1 text-xs font-bold uppercase tracking-wider text-[#76768C] dark:text-[#9898B0]">
            {query.trim() ? 'Results' : 'Suggested friends'}
          </h1>

          {loading ? (
            <div className="space-y-3 pt-1">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div
                  key={idx}
                  className="flex items-center gap-3 rounded-2xl border border-black/6 dark:border-white/8 bg-white dark:bg-[#15151F] p-3 animate-pulse"
                >
                  <div className="h-12 w-12 rounded-full bg-black/8 dark:bg-white/10" />
                  <div className="flex-1 space-y-2">
                    <div className="h-3.5 w-32 rounded bg-black/8 dark:bg-white/10" />
                    <div className="h-3 w-24 rounded bg-black/6 dark:bg-white/8" />
                  </div>
                </div>
              ))}
            </div>
          ) : error ? (
            <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-5 text-center space-y-2">
              <p className="text-sm text-rose-500 dark:text-rose-200">{error}</p>
              <button
                type="button"
                onClick={() => loadPeople(query)}
                className="text-xs font-semibold text-[#EC4899] hover:underline"
              >
                Try again
              </button>
            </div>
          ) : people.length === 0 ? (
            <div className="rounded-2xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-8 text-center space-y-1.5">
              <p className="text-sm font-semibold">
                {query.trim() ? 'No matches found' : 'You follow everyone here! 🔥'}
              </p>
              <p className="text-xs text-[#76768C] dark:text-[#9898B0]">
                {query.trim()
                  ? 'Try another username or county friend.'
                  : 'New members will appear here as they join.'}
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {people.map((person) => (
                <div
                  key={person.id}
                  className="flex items-center gap-3 rounded-2xl border border-black/6 dark:border-white/8 bg-white dark:bg-[#15151F] p-3"
                >
                  <button
                    type="button"
                    onClick={() => navigate(`/profile/${person.id}`)}
                    className="flex min-w-0 flex-1 items-center gap-3 text-left cursor-pointer"
                  >
                    <Avatar
                      src={person.avatar_url}
                      name={person.display_name || person.username}
                      size="md"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold">{person.display_name}</p>
                      <p className="truncate text-xs text-[#76768C] dark:text-[#9898B0]">
                        @{person.username}
                        {person.county ? ` · ${person.county}` : ''}
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleToggleFollow(person)}
                    className={`inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full px-4 text-xs font-semibold transition-all cursor-pointer active:scale-95 ${
                      person.i_follow
                        ? 'border border-black/12 dark:border-white/15 bg-transparent text-[#111118] dark:text-[#F5F5FA]'
                        : 'bg-brand-gradient text-white shadow-brand-glow'
                    }`}
                  >
                    {person.i_follow ? (
                      <>
                        <UserCheck size={14} />
                        <span>Following</span>
                      </>
                    ) : (
                      <>
                        <UserPlus size={14} />
                        <span>Follow</span>
                      </>
                    )}
                  </button>
                </div>
              ))}
            </div>
          )}
        </main>
      </div>
    </MobileShell>
  );
}
