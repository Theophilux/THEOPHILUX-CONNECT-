import {
  ArrowLeft,
  Ban,
  Camera,
  ChevronRight,
  Crown,
  Flag,
  Grid3X3,
  LogOut,
  MapPin,
  MessageCircle,
  Moon,
  MoreHorizontal,
  Sun,
  UserCheck,
  UserPlus,
  X,
  Zap,
} from 'lucide-react';
import { AnimatePresence } from 'motion/react';
import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Avatar } from '../components/Avatar';
import { BottomNav } from '../components/BottomNav';
import { Chip } from '../components/Chip';
import { CommentsSheet } from '../components/CommentsSheet';
import { GradientButton } from '../components/GradientButton';
import { LevelBadge } from '../components/LevelBadge';
import { MobileShell } from '../components/MobileShell';
import { PostCard } from '../components/PostCard';
import { TextInput } from '../components/TextInput';
import { useAuth } from '../hooks/useAuth';
import { notifyInboxRefresh } from '../hooks/useConversations';
import { useIsAdultUser } from '../hooks/useDating';
import { useTheme } from '../hooks/useTheme';
import { useToast } from '../hooks/useToast';
import { fetchCaptionPermissions } from '../lib/captionThis';
import { cropAndCompressSquareAvatar } from '../lib/imageUtils';
import { getBadgesForCount } from '../lib/levels';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { FeedPost, PersonSummary, Profile, ProfileStats, RelationOption } from '../lib/types';

const REPORT_REASONS = [
  'Spam or fake account',
  'Harassment or bullying',
  'Inappropriate profile or posts',
  'Impersonation',
  'Something else',
] as const;

export function Profile() {
  const { userId: paramUserId } = useParams<{ userId?: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const { user, isOwner, refreshProfile, signOut } = useAuth();
  const { ready: adultReady, isAdult } = useIsAdultUser();
  const { theme, toggleTheme } = useTheme();
  const { showToast } = useToast();

  const targetUserId = paramUserId || user?.id || '';
  const isOwnProfile = Boolean(user && targetUserId === user.id);
  const [hasAdminAccess, setHasAdminAccess] = useState(isOwner);

  useEffect(() => {
    if (!isOwnProfile || !user || !isSupabaseConfigured) {
      setHasAdminAccess(false);
      return;
    }
    if (isOwner) setHasAdminAccess(true);
    let active = true;
    fetchCaptionPermissions()
      .then((p) => {
        if (active) {
          setHasAdminAccess(
            isOwner || p.is_founder || p.is_global_admin || p.is_community_admin
          );
        }
      })
      .catch(() => {
        if (active) setHasAdminAccess(isOwner);
      });
    return () => {
      active = false;
    };
  }, [isOwnProfile, isOwner, user]);

  const [profile, setProfile] = useState<Profile | null>(null);
  const [relation, setRelation] = useState<RelationOption | null>(null);
  const [stats, setStats] = useState<ProfileStats | null>(null);
  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [completedChallengesCount, setCompletedChallengesCount] = useState<number>(0);
  const [whatsappNumber, setWhatsappNumber] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Follow & actions state
  const [followBusy, setFollowBusy] = useState(false);
  const [messageBusy, setMessageBusy] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState<string>(REPORT_REASONS[0]);
  const [actionBusy, setActionBusy] = useState(false);

  // Followers / Following list sheet
  const [listSheetType, setListSheetType] = useState<'followers' | 'following' | null>(null);
  const [listPeople, setListPeople] = useState<PersonSummary[]>([]);
  const [listLoading, setListLoading] = useState(false);

  // Edit profile modal (own profile)
  const [editOpen, setEditOpen] = useState(false);
  const [editDisplayName, setEditDisplayName] = useState('');
  const [editBio, setEditBio] = useState('');
  const [editWhatsapp, setEditWhatsapp] = useState('');
  const [editAvatarBlob, setEditAvatarBlob] = useState<Blob | null>(null);
  const [editAvatarPreview, setEditAvatarPreview] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const editFileRef = useRef<HTMLInputElement>(null);

  // Post viewer modal when tapping a grid thumbnail
  const [viewerPostId, setViewerPostId] = useState<string | null>(() => searchParams.get('post'));
  const [activeCommentsPost, setActiveCommentsPost] = useState<FeedPost | null>(null);
  const viewerItemRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const loadProfileData = useCallback(async () => {
    if (!targetUserId || !isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const [profileRes, statsRes, postsRes, submissionsRes] = await Promise.all([
        supabase
          .from('profiles')
          .select('id, username, display_name, avatar_url, bio, county, relation_id, xp')
          .eq('id', targetUserId)
          .maybeSingle(),
        supabase
          .from('profile_stats')
          .select('user_id, followers_count, following_count, posts_count, i_follow')
          .eq('user_id', targetUserId)
          .maybeSingle(),
        supabase
          .from('feed_posts')
          .select(
            'id, user_id, class_id, media_url, caption, created_at, username, display_name, avatar_url, county, likes_count, comments_count, liked_by_me'
          )
          .eq('user_id', targetUserId)
          .order('created_at', { ascending: false }),
        supabase
          .from('challenge_submissions')
          .select('challenge_id', { count: 'exact', head: true })
          .eq('user_id', targetUserId),
      ]);

      if (profileRes.error) throw profileRes.error;
      if (!profileRes.data) {
        setError('This profile could not be found.');
        setLoading(false);
        return;
      }

      const loadedProfile = profileRes.data as Profile;
      setProfile(loadedProfile);

      if (loadedProfile.relation_id) {
        const { data: relData } = await supabase
          .from('relation_options')
          .select('id, label, emoji, adult_only')
          .eq('id', loadedProfile.relation_id)
          .maybeSingle();
        setRelation((relData as RelationOption | null) ?? null);
      } else {
        setRelation(null);
      }

      setStats(
        (statsRes.data as ProfileStats | null) ?? {
          user_id: targetUserId,
          followers_count: 0,
          following_count: 0,
          posts_count: (postsRes.data ?? []).length,
          i_follow: false,
        }
      );

      setPosts((postsRes.data ?? []) as FeedPost[]);
      setCompletedChallengesCount(Math.max(0, Number(submissionsRes.count ?? 0) || 0));

      // Query contacts for WhatsApp button or own edit form
      const { data: contactRow } = await supabase
        .from('contacts')
        .select('whatsapp')
        .eq('user_id', targetUserId)
        .maybeSingle();

      const rawWa = contactRow?.whatsapp ? String(contactRow.whatsapp).trim() : '';
      setWhatsappNumber(rawWa || null);
    } catch {
      setError('Could not load this profile right now.');
    } finally {
      setLoading(false);
    }
  }, [isOwnProfile, targetUserId]);

  useEffect(() => {
    loadProfileData();
  }, [loadProfileData]);

  // Scroll to selected thumbnail post inside viewer modal
  useEffect(() => {
    if (!viewerPostId) return;
    const timer = window.setTimeout(() => {
      viewerItemRefs.current[viewerPostId]?.scrollIntoView({ behavior: 'auto', block: 'start' });
    }, 60);
    return () => window.clearTimeout(timer);
  }, [viewerPostId]);

  const handleToggleFollow = async () => {
    if (!user || !profile || !stats || isOwnProfile || followBusy || !isSupabaseConfigured) return;

    const nextFollow = !stats.i_follow;
    const prevStats = stats;

    setFollowBusy(true);
    setStats({
      ...stats,
      i_follow: nextFollow,
      followers_count: Math.max(0, stats.followers_count + (nextFollow ? 1 : -1)),
    });

    try {
      if (nextFollow) {
        const { error: insErr } = await supabase
          .from('follows')
          .insert({ follower_id: user.id, following_id: profile.id });
        if (insErr) throw insErr;
      } else {
        const { error: delErr } = await supabase
          .from('follows')
          .delete()
          .eq('follower_id', user.id)
          .eq('following_id', profile.id);
        if (delErr) throw delErr;
      }
    } catch {
      setStats(prevStats);
      showToast('Could not update follow status right now.', 'error');
    } finally {
      setFollowBusy(false);
    }
  };

  const handleMessageUser = async () => {
    if (!user || !profile || isOwnProfile || messageBusy || !isSupabaseConfigured) return;

    setMessageBusy(true);
    try {
      const { data, error: rpcErr } = await supabase.rpc('get_or_create_dm', {
        other: profile.id,
      });
      if (rpcErr) throw rpcErr;
      if (!data) throw new Error('No conversation id returned');

      notifyInboxRefresh();
      navigate(`/chats/${String(data)}`);
    } catch (err) {
      const msg =
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: unknown }).message).toLowerCase()
          : '';

      if (msg.includes('not_allowed')) {
        showToast('You can message this person once you follow each other 💛', 'info');
      } else if (msg.includes('blocked')) {
        showToast("You can't message this person.", 'error');
      } else {
        showToast('Could not start chat right now. Please try again.', 'error');
      }
    } finally {
      setMessageBusy(false);
    }
  };

  const openFollowList = async (type: 'followers' | 'following') => {
    if (!targetUserId || !user || !isSupabaseConfigured) return;
    setListSheetType(type);
    setListLoading(true);
    setListPeople([]);

    try {
      const columnToSelect = type === 'followers' ? 'follower_id' : 'following_id';
      const filterColumn = type === 'followers' ? 'following_id' : 'follower_id';

      const { data: followRows, error: fErr } = await supabase
        .from('follows')
        .select(columnToSelect)
        .eq(filterColumn, targetUserId);

      if (fErr) throw fErr;

      const ids = (followRows ?? []).map((r) => String((r as Record<string, unknown>)[columnToSelect]));
      if (ids.length === 0) {
        setListPeople([]);
        return;
      }

      const [{ data: profilesData }, { data: myFollowingRows }] = await Promise.all([
        supabase
          .from('profiles')
          .select('id, username, display_name, avatar_url, county')
          .in('id', ids),
        supabase.from('follows').select('following_id').eq('follower_id', user.id),
      ]);

      const myFollowingSet = new Set((myFollowingRows ?? []).map((r) => String(r.following_id)));
      setListPeople(
        ((profilesData ?? []) as PersonSummary[]).map((p) => ({
          ...p,
          i_follow: myFollowingSet.has(p.id),
        }))
      );
    } catch {
      showToast('Could not load list right now.', 'error');
    } finally {
      setListLoading(false);
    }
  };

  const handleToggleFollowInList = async (person: PersonSummary) => {
    if (!user || person.id === user.id || !isSupabaseConfigured) return;
    const nextFollow = !person.i_follow;

    setListPeople((prev) =>
      prev.map((p) => (p.id === person.id ? { ...p, i_follow: nextFollow } : p))
    );

    try {
      if (nextFollow) {
        const { error: insErr } = await supabase
          .from('follows')
          .insert({ follower_id: user.id, following_id: person.id });
        if (insErr) throw insErr;
      } else {
        const { error: delErr } = await supabase
          .from('follows')
          .delete()
          .eq('follower_id', user.id)
          .eq('following_id', person.id);
        if (delErr) throw delErr;
      }
      if (isOwnProfile && listSheetType === 'following' && stats) {
        setStats({
          ...stats,
          following_count: Math.max(0, stats.following_count + (nextFollow ? 1 : -1)),
        });
      }
    } catch {
      setListPeople((prev) =>
        prev.map((p) => (p.id === person.id ? { ...p, i_follow: person.i_follow } : p))
      );
      showToast('Could not update follow status.', 'error');
    }
  };

  const handleOpenEdit = () => {
    if (!profile) return;
    setEditDisplayName(profile.display_name || '');
    setEditBio(profile.bio || '');
    setEditWhatsapp(whatsappNumber || '');
    setEditAvatarBlob(null);
    setEditAvatarPreview(profile.avatar_url);
    setEditOpen(true);
  };

  const handleEditAvatarPick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('Choose a JPG, PNG, or WebP image.', 'error');
      return;
    }

    try {
      const reader = new FileReader();
      const dataUrl = await new Promise<string>((resolve, reject) => {
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Read failed'));
        reader.readAsDataURL(file);
      });
      const { blob, previewUrl } = await cropAndCompressSquareAvatar(dataUrl);
      setEditAvatarBlob(blob);
      setEditAvatarPreview(previewUrl);
    } catch {
      showToast('Could not prepare that image.', 'error');
    }
  };

  const handleSaveProfile = async () => {
    if (!user || !profile || !isSupabaseConfigured) return;
    const cleanName = editDisplayName.trim();
    if (cleanName.length < 2) {
      showToast('Display name needs at least 2 characters.', 'warning');
      return;
    }

    setSavingProfile(true);
    try {
      let nextAvatarUrl = profile.avatar_url;

      if (editAvatarBlob) {
        const path = `${user.id}/avatar.jpg`;
        const { error: uploadErr } = await supabase.storage
          .from('avatars')
          .upload(path, editAvatarBlob, { upsert: true, contentType: 'image/jpeg' });
        if (uploadErr) throw uploadErr;

        const { data: urlData } = supabase.storage.from('avatars').getPublicUrl(path);
        nextAvatarUrl = `${urlData.publicUrl}?t=${Date.now()}`;
      }

      const { error: updateErr } = await supabase
        .from('profiles')
        .update({
          display_name: cleanName,
          bio: editBio.trim() || null,
          avatar_url: nextAvatarUrl,
        })
        .eq('id', user.id);

      if (updateErr) throw updateErr;

      const cleanWa = editWhatsapp.trim();
      if (cleanWa !== (whatsappNumber || '')) {
        await supabase.from('contacts').upsert(
          {
            user_id: user.id,
            whatsapp: cleanWa || null,
          },
          { onConflict: 'user_id' }
        );
      }

      await refreshProfile();
      await loadProfileData();
      setEditOpen(false);
      showToast('Profile updated! ✨', 'success');
    } catch {
      showToast('Could not save your changes right now.', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleBlockUser = async () => {
    if (!user || !profile || isOwnProfile || !isSupabaseConfigured) return;
    setActionBusy(true);
    try {
      const { error: blockErr } = await supabase.from('blocks').insert({
        blocker_id: user.id,
        blocked_id: profile.id,
      });
      if (blockErr && !String(blockErr.message).toLowerCase().includes('duplicate')) {
        throw blockErr;
      }
      setMenuOpen(false);
      showToast(`Blocked @${profile.username}`, 'info');
      navigate('/home', { replace: true });
    } catch {
      showToast('Could not block user right now.', 'error');
    } finally {
      setActionBusy(false);
    }
  };

  const handleSubmitReport = async () => {
    if (!user || !profile || isOwnProfile || !isSupabaseConfigured) return;
    setActionBusy(true);
    try {
      const { error: repErr } = await supabase.from('reports').insert({
        reporter_id: user.id,
        target_user_id: profile.id,
        reason: reportReason,
      });
      if (repErr) throw repErr;
      setReportOpen(false);
      showToast('Report submitted. Thanks for keeping the vibe safe.', 'success');
    } catch {
      showToast('Could not send report right now.', 'error');
    } finally {
      setActionBusy(false);
    }
  };

  const handlePostToggleLike = async (postId: string) => {
    if (!user || !isSupabaseConfigured) return;
    const target = posts.find((p) => p.id === postId);
    if (!target) return;

    const nextLiked = !target.liked_by_me;
    setPosts((prev) =>
      prev.map((p) =>
        p.id === postId
          ? {
              ...p,
              liked_by_me: nextLiked,
              likes_count: Math.max(0, p.likes_count + (nextLiked ? 1 : -1)),
            }
          : p
      )
    );

    try {
      if (nextLiked) {
        const { error: lErr } = await supabase
          .from('post_likes')
          .insert({ post_id: postId, user_id: user.id });
        if (lErr) throw lErr;
      } else {
        const { error: uErr } = await supabase
          .from('post_likes')
          .delete()
          .eq('post_id', postId)
          .eq('user_id', user.id);
        if (uErr) throw uErr;
      }
    } catch {
      setPosts((prev) =>
        prev.map((p) =>
          p.id === postId
            ? { ...p, liked_by_me: target.liked_by_me, likes_count: target.likes_count }
            : p
        )
      );
      showToast('Could not update like right now.', 'error');
    }
  };

  const handleDeletePost = async (postId: string) => {
    if (!user || !isSupabaseConfigured) return;
    const prevPosts = posts;
    setPosts((prev) => prev.filter((p) => p.id !== postId));
    if (stats) {
      setStats({ ...stats, posts_count: Math.max(0, stats.posts_count - 1) });
    }

    try {
      const { error: delErr } = await supabase
        .from('posts')
        .delete()
        .eq('id', postId)
        .eq('user_id', user.id);
      if (delErr) throw delErr;
      showToast('Post deleted', 'info');
    } catch {
      setPosts(prevPosts);
      showToast('Could not delete post right now.', 'error');
    }
  };

  const whatsappClean = whatsappNumber ? whatsappNumber.replace(/[^\d]/g, '') : '';

  return (
    <MobileShell withBottomNavPadding>
      <div className="flex flex-1 flex-col pb-6">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-black/6 dark:border-white/8 bg-[#F6F6FA]/92 dark:bg-[#0B0B12]/92 px-4 backdrop-blur-md">
          <div className="flex items-center gap-2 min-w-0">
            {paramUserId && (
              <button
                type="button"
                onClick={() => navigate(-1)}
                aria-label="Go back"
                className="flex h-11 w-11 -ml-2 items-center justify-center rounded-full text-[#525266] dark:text-[#B4B4C7] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              >
                <ArrowLeft size={20} />
              </button>
            )}
            <h1 className="font-display text-base font-bold truncate">
              {profile ? `@${profile.username}` : 'Profile'}
            </h1>
          </div>

          <div className="flex items-center gap-1">
            {isOwnProfile ? (
              <>
                <button
                  type="button"
                  onClick={toggleTheme}
                  aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
                  className="flex h-11 w-11 items-center justify-center rounded-full text-[#525266] dark:text-[#B4B4C7] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                >
                  {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await signOut();
                    navigate('/', { replace: true });
                  }}
                  aria-label="Log out"
                  className="flex h-11 w-11 items-center justify-center rounded-full text-[#525266] dark:text-[#B4B4C7] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                >
                  <LogOut size={18} />
                </button>
              </>
            ) : profile ? (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setMenuOpen((p) => !p)}
                  aria-label="User options"
                  className="flex h-11 w-11 items-center justify-center rounded-full text-[#525266] dark:text-[#B4B4C7] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                >
                  <MoreHorizontal size={20} />
                </button>

                {menuOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-20"
                      onClick={() => setMenuOpen(false)}
                      aria-hidden="true"
                    />
                    <div className="absolute right-0 top-11 z-30 w-44 overflow-hidden rounded-2xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] shadow-xl py-1">
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          setReportOpen(true);
                        }}
                        className="flex min-h-[44px] w-full items-center gap-2.5 px-4 text-sm font-semibold hover:bg-black/5 dark:hover:bg-white/8 cursor-pointer"
                      >
                        <Flag size={16} className="text-amber-500" />
                        <span>Report</span>
                      </button>
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={handleBlockUser}
                        className="flex min-h-[44px] w-full items-center gap-2.5 px-4 text-sm font-semibold text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                      >
                        <Ban size={16} />
                        <span>Block</span>
                      </button>
                    </div>
                  </>
                )}
              </div>
            ) : null}
          </div>
        </header>

        {loading ? (
          <div className="p-5 space-y-5 animate-pulse">
            <div className="flex flex-col items-center gap-3">
              <div className="h-28 w-28 rounded-full bg-black/8 dark:bg-white/10" />
              <div className="h-5 w-40 rounded bg-black/8 dark:bg-white/10" />
              <div className="h-3.5 w-28 rounded bg-black/6 dark:bg-white/8" />
            </div>
            <div className="grid grid-cols-3 gap-2">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="aspect-square rounded-lg bg-black/8 dark:bg-white/10" />
              ))}
            </div>
          </div>
        ) : error || !profile ? (
          <div className="m-5 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-6 text-center space-y-3">
            <p className="text-sm text-rose-500 dark:text-rose-200">
              {error || 'Profile unavailable.'}
            </p>
            <GradientButton variant="secondary" fullWidth={false} onClick={loadProfileData}>
              Try again
            </GradientButton>
          </div>
        ) : (
          <main className="space-y-5">
            {/* Profile Header */}
            <section className="px-5 pt-5 space-y-4">
              <div className="flex flex-col items-center text-center space-y-3">
                <Avatar src={profile.avatar_url} name={profile.display_name} size="xl" ring />

                <div className="space-y-1">
                  <h2 className="font-display text-xl font-bold">{profile.display_name}</h2>
                  <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs text-[#525266] dark:text-[#9898B0]">
                    <span>@{profile.username}</span>
                    {profile.county && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1">
                          <MapPin size={12} className="text-[#F59E0B]" />
                          {profile.county}
                        </span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 font-bold text-[#F59E0B] tabular-nums">
                      <Zap size={12} className="fill-[#F59E0B]" />
                      {profile.xp ?? 0} XP
                    </span>
                  </div>
                </div>

                {relation && (
                  <div className="w-full max-w-[230px]">
                    <Chip emoji={relation.emoji} label={relation.label} selected />
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-center gap-2 pt-0.5">
                  <LevelBadge xp={profile.xp} />
                  <span className="text-xs font-semibold text-[#525266] dark:text-[#B4B4C7] tabular-nums">
                    {completedChallengesCount}{' '}
                    {completedChallengesCount === 1 ? 'challenge' : 'challenges'} completed
                  </span>
                </div>

                {profile.bio && (
                  <p className="max-w-sm text-sm leading-relaxed text-[#111118] dark:text-[#E8E8F2]">
                    {profile.bio}
                  </p>
                )}
              </div>

              {/* Achievement Badges Row */}
              <div className="rounded-2xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold">Badges</span>
                  <span className="text-[#76768C] dark:text-[#9898B0] tabular-nums">
                    {getBadgesForCount(completedChallengesCount).filter((b) => b.unlocked).length} / 6
                  </span>
                </div>
                <div className="no-scrollbar flex items-stretch gap-2 overflow-x-auto pb-0.5">
                  {getBadgesForCount(completedChallengesCount).map((badge) => (
                    <div
                      key={badge.id}
                      title={`${badge.name} (${badge.threshold} challenges)`}
                      className={`flex min-w-[82px] shrink-0 flex-col items-center justify-center rounded-xl border px-2 py-2 text-center transition-all ${
                        badge.unlocked
                          ? 'border-[#EC4899]/40 bg-gradient-to-b from-[#7C3AED]/10 to-[#EC4899]/10'
                          : 'border-black/6 dark:border-white/6 bg-black/[0.02] dark:bg-white/[0.02] opacity-40 grayscale'
                      }`}
                    >
                      <span className="text-xl leading-none" aria-hidden="true">
                        {badge.emoji}
                      </span>
                      <span className="mt-1.5 text-[10.5px] font-bold leading-tight whitespace-nowrap">
                        {badge.name}
                      </span>
                      <span className="text-[9.5px] text-[#76768C] dark:text-[#9898B0] tabular-nums">
                        {badge.threshold}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Stats Row */}
              <div className="grid grid-cols-3 rounded-2xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] py-3 text-center">
                <div className="px-2">
                  <p className="font-display text-lg font-bold tabular-nums">
                    {stats?.posts_count ?? posts.length}
                  </p>
                  <p className="text-xs text-[#76768C] dark:text-[#9898B0]">Posts</p>
                </div>

                <button
                  type="button"
                  onClick={() => openFollowList('followers')}
                  className="border-x border-black/6 dark:border-white/8 px-2 cursor-pointer hover:opacity-80"
                >
                  <p className="font-display text-lg font-bold tabular-nums">
                    {stats?.followers_count ?? 0}
                  </p>
                  <p className="text-xs text-[#76768C] dark:text-[#9898B0]">Followers</p>
                </button>

                <button
                  type="button"
                  onClick={() => openFollowList('following')}
                  className="px-2 cursor-pointer hover:opacity-80"
                >
                  <p className="font-display text-lg font-bold tabular-nums">
                    {stats?.following_count ?? 0}
                  </p>
                  <p className="text-xs text-[#76768C] dark:text-[#9898B0]">Following</p>
                </button>
              </div>

              {/* Primary Action Buttons */}
              {isOwnProfile ? (
                <div className="space-y-2.5">
                  <div className="flex gap-2.5">
                    <GradientButton variant="secondary" onClick={handleOpenEdit}>
                      Edit profile
                    </GradientButton>
                  </div>

                  {hasAdminAccess && (
                    <button
                      type="button"
                      onClick={() => navigate('/games/caption-this?tab=admin')}
                      className="flex min-h-[60px] w-full items-center justify-between gap-3 rounded-2xl border border-[#F59E0B]/40 bg-gradient-to-r from-[#0D1B38] via-[#13264D] to-[#0D1B38] px-4 py-3 text-left text-white transition-transform active:scale-[0.99] cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          aria-hidden="true"
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F59E0B] text-[#061024]"
                        >
                          <Crown size={20} />
                        </span>
                        <div className="min-w-0">
                          <p className="font-display text-sm font-bold text-white">
                            {isOwner ? 'Founder & Owner Admin Studio' : 'Admin Studio'}
                          </p>
                          <p className="text-xs text-[#FBBF24] truncate">
                            Create competitions, moderate, adjust points &amp; manage admins
                          </p>
                        </div>
                      </div>
                      <ChevronRight size={18} className="shrink-0 text-[#FBBF24]" />
                    </button>
                  )}

                  {adultReady && isAdult && (
                    <button
                      type="button"
                      onClick={() => navigate('/dating')}
                      className="flex min-h-[60px] w-full items-center justify-between gap-3 rounded-2xl border border-[#EC4899]/35 bg-gradient-to-r from-[#7C3AED]/12 via-[#EC4899]/12 to-[#F59E0B]/12 px-4 py-3 text-left transition-transform active:scale-[0.99] cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          aria-hidden="true"
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-gradient text-lg text-white shadow-brand-glow"
                        >
                          💘
                        </span>
                        <div className="min-w-0">
                          <p className="font-display text-sm font-bold">Dating 💘</p>
                          <p className="text-xs text-[#525266] dark:text-[#B4B4C7] truncate">
                            Discover 18+ matches &amp; Date Dares
                          </p>
                        </div>
                      </div>
                      <ChevronRight size={18} className="shrink-0 text-[#EC4899]" />
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-2 gap-2.5">
                    <GradientButton
                      variant={stats?.i_follow ? 'secondary' : 'primary'}
                      onClick={handleToggleFollow}
                      loading={followBusy}
                    >
                      <span className="inline-flex items-center gap-1.5">
                        {stats?.i_follow ? <UserCheck size={16} /> : <UserPlus size={16} />}
                        <span>{stats?.i_follow ? 'Following' : 'Follow'}</span>
                      </span>
                    </GradientButton>

                    <GradientButton
                      variant="secondary"
                      loading={messageBusy}
                      onClick={handleMessageUser}
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <MessageCircle size={16} />
                        <span>Message</span>
                      </span>
                    </GradientButton>
                  </div>

                  {whatsappClean && (
                    <a
                      href={`https://wa.me/${whatsappClean}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-emerald-600 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-emerald-600/25 transition-all hover:bg-emerald-500 active:scale-[0.98]"
                    >
                      <MessageCircle size={17} />
                      <span>Chat on WhatsApp</span>
                    </a>
                  )}
                </div>
              )}
            </section>

            {/* Posts 3-column grid */}
            <section className="border-t border-black/6 dark:border-white/8 pt-3">
              <div className="flex items-center justify-center gap-1.5 pb-3 text-xs font-semibold uppercase tracking-wider text-[#76768C] dark:text-[#9898B0]">
                <Grid3X3 size={14} />
                <span>Posts</span>
              </div>

              {posts.length === 0 ? (
                <div className="mx-5 rounded-2xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-8 text-center space-y-3">
                  <p className="text-sm font-semibold">
                    {isOwnProfile ? 'Share your first post 📸' : 'No posts yet'}
                  </p>
                  {isOwnProfile && (
                    <div className="flex justify-center">
                      <GradientButton fullWidth={false} onClick={() => navigate('/add')}>
                        Create post
                      </GradientButton>
                    </div>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-0.5 px-0.5">
                  {posts.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setViewerPostId(p.id)}
                      className="relative aspect-square overflow-hidden bg-[#15151F] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EC4899]"
                    >
                      <img
                        src={p.media_url}
                        alt={p.caption || 'Post thumbnail'}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover transition-transform duration-200 hover:scale-105"
                      />
                    </button>
                  ))}
                </div>
              )}
            </section>
          </main>
        )}
      </div>

      <BottomNav />

      {/* Scrollable Post Viewer Overlay */}
      {viewerPostId && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="User posts"
          className="fixed inset-0 z-50 flex justify-center bg-[#F6F6FA] dark:bg-[#0B0B12]"
        >
          <div className="flex h-full w-full max-w-[480px] flex-col">
            <header className="flex h-14 shrink-0 items-center justify-between border-b border-black/6 dark:border-white/8 px-4">
              <button
                type="button"
                onClick={() => setViewerPostId(null)}
                aria-label="Back to profile grid"
                className="flex h-11 w-11 -ml-2 items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              >
                <ArrowLeft size={20} />
              </button>
              <h2 className="font-display text-sm font-bold">
                {profile ? `@${profile.username}` : 'Posts'}
              </h2>
              <div className="w-11" aria-hidden="true" />
            </header>

            <div className="flex-1 overflow-y-auto pb-8">
              {posts.map((p) => (
                <div
                  key={p.id}
                  ref={(el) => {
                    viewerItemRefs.current[p.id] = el;
                  }}
                >
                  <PostCard
                    post={p}
                    onToggleLike={handlePostToggleLike}
                    onOpenComments={setActiveCommentsPost}
                    onDeletePost={handleDeletePost}
                    onUserBlocked={() => {
                      setViewerPostId(null);
                      navigate('/home', { replace: true });
                    }}
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <AnimatePresence>
        {activeCommentsPost && (
          <CommentsSheet
            post={activeCommentsPost}
            onClose={() => setActiveCommentsPost(null)}
            onCommentCountChange={(postId, delta) =>
              setPosts((prev) =>
                prev.map((p) =>
                  p.id === postId
                    ? { ...p, comments_count: Math.max(0, p.comments_count + delta) }
                    : p
                )
              )
            }
          />
        )}
      </AnimatePresence>

      {/* Followers / Following Sheet */}
      {listSheetType && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={listSheetType === 'followers' ? 'Followers' : 'Following'}
          onClick={() => setListSheetType(null)}
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex h-[70dvh] w-full max-w-[480px] flex-col rounded-t-3xl border-t border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-black/6 dark:border-white/8 px-4 py-3">
              <div className="w-10" aria-hidden="true" />
              <h2 className="font-display text-sm font-bold capitalize">{listSheetType}</h2>
              <button
                type="button"
                onClick={() => setListSheetType(null)}
                aria-label="Close list"
                className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10"
              >
                <X size={18} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
              {listLoading ? (
                <div className="space-y-3">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <div key={i} className="h-14 animate-pulse rounded-2xl bg-black/6 dark:bg-white/8" />
                  ))}
                </div>
              ) : listPeople.length === 0 ? (
                <p className="py-12 text-center text-sm text-[#76768C] dark:text-[#9898B0]">
                  {listSheetType === 'followers' ? 'No followers yet' : 'Not following anyone yet'}
                </p>
              ) : (
                listPeople.map((person) => (
                  <div
                    key={person.id}
                    className="flex items-center gap-3 rounded-2xl border border-black/6 dark:border-white/8 p-2.5"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setListSheetType(null);
                        navigate(`/profile/${person.id}`);
                      }}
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
                        </p>
                      </div>
                    </button>

                    {user && person.id !== user.id && (
                      <button
                        type="button"
                        onClick={() => handleToggleFollowInList(person)}
                        className={`min-h-[38px] shrink-0 rounded-full px-4 text-xs font-semibold cursor-pointer ${
                          person.i_follow
                            ? 'border border-black/12 dark:border-white/15'
                            : 'bg-brand-gradient text-white shadow-brand-glow'
                        }`}
                      >
                        {person.i_follow ? 'Following' : 'Follow'}
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Edit Profile Sheet */}
      {editOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Edit profile"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-4"
        >
          <div className="w-full max-w-[420px] rounded-3xl border border-white/12 bg-white dark:bg-[#15151F] p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold">Edit profile</h2>
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                aria-label="Close edit profile"
                className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10"
              >
                <X size={18} />
              </button>
            </div>

            <input
              ref={editFileRef}
              type="file"
              accept="image/*"
              onChange={handleEditAvatarPick}
              className="hidden"
            />

            <div className="flex flex-col items-center gap-2">
              <button
                type="button"
                onClick={() => editFileRef.current?.click()}
                className="relative group cursor-pointer"
              >
                <Avatar src={editAvatarPreview} name={editDisplayName || 'You'} size="xl" ring />
                <span className="absolute right-0 bottom-0 flex h-9 w-9 items-center justify-center rounded-full bg-brand-gradient text-white shadow-md">
                  <Camera size={16} />
                </span>
              </button>
              <span className="text-xs text-[#76768C] dark:text-[#9898B0]">
                Tap photo to update
              </span>
            </div>

            <TextInput
              label="Display name"
              value={editDisplayName}
              maxLength={40}
              onChange={(e) => setEditDisplayName(e.target.value)}
            />

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="edit-bio" className="text-sm font-medium">
                  Bio
                </label>
                <span className="text-[#76768C] tabular-nums">{editBio.length} / 160</span>
              </div>
              <textarea
                id="edit-bio"
                rows={3}
                maxLength={160}
                placeholder="Tell your friends what you're about..."
                value={editBio}
                onChange={(e) => setEditBio(e.target.value)}
                className="w-full rounded-2xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#0B0B12] px-4 py-3 text-sm text-[#111118] dark:text-[#F5F5FA] placeholder:text-[#76768C] focus:border-[#EC4899] focus:outline-none resize-none"
              />
            </div>

            <TextInput
              label="WhatsApp number (optional)"
              type="tel"
              placeholder="e.g. 254712345678"
              value={editWhatsapp}
              maxLength={20}
              onChange={(e) => setEditWhatsapp(e.target.value)}
            />

            <div className="flex gap-2.5 pt-1">
              <GradientButton variant="secondary" onClick={() => setEditOpen(false)}>
                Cancel
              </GradientButton>
              <GradientButton onClick={handleSaveProfile} loading={savingProfile}>
                Save changes
              </GradientButton>
            </div>
          </div>
        </div>
      )}

      {/* Report Profile Modal */}
      {reportOpen && profile && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Report user"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-4"
        >
          <div className="w-full max-w-[420px] rounded-3xl border border-white/12 bg-white dark:bg-[#15151F] p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold">Report @{profile.username}</h3>
              <button
                type="button"
                onClick={() => setReportOpen(false)}
                aria-label="Close report dialog"
                className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-2">
              {REPORT_REASONS.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setReportReason(r)}
                  className={`flex min-h-[44px] w-full items-center rounded-2xl border px-4 text-sm font-medium cursor-pointer ${
                    reportReason === r
                      ? 'border-[#EC4899] bg-[#EC4899]/10 text-[#EC4899]'
                      : 'border-black/10 dark:border-white/10'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>

            <div className="flex gap-2.5">
              <GradientButton variant="secondary" onClick={() => setReportOpen(false)}>
                Cancel
              </GradientButton>
              <GradientButton onClick={handleSubmitReport} loading={actionBusy}>
                Submit report
              </GradientButton>
            </div>
          </div>
        </div>
      )}
    </MobileShell>
  );
}
