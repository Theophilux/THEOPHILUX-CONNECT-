import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { Contact, Profile, RelationOption } from '../lib/types';

export const FOUNDER_EMAIL = 'mogakatheophilus310@gmail.com';

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  contact: Contact | null;
  relation: RelationOption | null;
  isOwner: boolean;
  loading: boolean;
  profileLoading: boolean;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [contact, setContact] = useState<Contact | null>(null);
  const [relation, setRelation] = useState<RelationOption | null>(null);
  const [loading, setLoading] = useState(true);
  const [profileLoading, setProfileLoading] = useState(false);

  const fetchUserRecords = useCallback(async (userId: string) => {
    if (!isSupabaseConfigured) return;
    setProfileLoading(true);
    try {
      const { data: profileData } = await supabase
        .from('profiles')
        .select('id, username, display_name, avatar_url, bio, county, date_of_birth, relation_id, xp, created_at')
        .eq('id', userId)
        .maybeSingle();

      if (profileData) {
        let relationData: RelationOption | null = null;
        if (profileData.relation_id) {
          const { data: rel } = await supabase
            .from('relation_options')
            .select('id, label, emoji, adult_only')
            .eq('id', profileData.relation_id)
            .maybeSingle();
          relationData = rel ?? null;
        }
        setRelation(relationData);
        setProfile({ ...profileData, relation: relationData });
      } else {
        setProfile(null);
        setRelation(null);
      }

      const { data: contactData } = await supabase
        .from('contacts')
        .select('user_id, phone, whatsapp, whatsapp_visibility')
        .eq('user_id', userId)
        .maybeSingle();

      setContact(contactData ?? null);
    } finally {
      setProfileLoading(false);
    }
  }, []);

  useEffect(() => {
    let mounted = true;

    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      setSession(data.session ?? null);
      if (data.session?.user) {
        fetchUserRecords(data.session.user.id);
      }
      setLoading(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!mounted) return;
      setSession(nextSession);
      if (nextSession?.user) {
        fetchUserRecords(nextSession.user.id);
      } else {
        setProfile(null);
        setContact(null);
        setRelation(null);
      }
      setLoading(false);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [fetchUserRecords]);

  const refreshProfile = useCallback(async () => {
    if (session?.user?.id) {
      await fetchUserRecords(session.user.id);
    }
  }, [session?.user?.id, fetchUserRecords]);

  const signOut = useCallback(async () => {
    if (isSupabaseConfigured) {
      await supabase.auth.signOut();
    }
    setSession(null);
    setProfile(null);
    setContact(null);
    setRelation(null);
  }, []);

  const isOwner =
    Boolean(session?.user?.email) &&
    session!.user.email!.trim().toLowerCase() === FOUNDER_EMAIL;

  return (
    <AuthContext.Provider
      value={{
        session,
        user: session?.user ?? null,
        profile,
        contact,
        relation,
        isOwner,
        loading,
        profileLoading,
        refreshProfile,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
