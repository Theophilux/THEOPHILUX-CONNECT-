export type WhatsappVisibility = 'private' | 'friends' | 'everyone';

export interface RelationOption {
  id: string | number;
  label: string;
  emoji: string;
  adult_only: boolean;
}

export interface Profile {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  bio?: string | null;
  county: string | null;
  date_of_birth: string | null;
  relation_id: string | null;
  xp: number;
  created_at?: string;
  relation?: RelationOption | null;
}

export interface Contact {
  user_id: string;
  phone: string | null;
  whatsapp: string | null;
  whatsapp_visibility: WhatsappVisibility;
}

export interface FeedPost {
  id: string;
  user_id: string;
  class_id?: string | null;
  media_url: string;
  caption: string | null;
  created_at: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  county: string | null;
  likes_count: number;
  comments_count: number;
  liked_by_me: boolean;
}

export interface PostComment {
  id: string;
  post_id: string;
  user_id: string;
  body: string;
  created_at: string;
  profiles?: {
    username: string;
    avatar_url: string | null;
  } | null;
}

export interface StoryItem {
  id: string;
  user_id: string;
  media_url: string;
  caption: string | null;
  created_at: string;
  expires_at: string;
}

export interface StoryGroup {
  user_id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  stories: StoryItem[];
  hasUnviewed: boolean;
}

export interface ProfileStats {
  user_id: string;
  followers_count: number;
  following_count: number;
  posts_count: number;
  i_follow: boolean;
}

export interface PersonSummary {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  county: string | null;
  i_follow?: boolean;
}

export interface ConversationInboxItem {
  conversation_id: string;
  is_group: boolean;
  title: string | null;
  last_body: string | null;
  last_at: string | null;
  unread_count: number;
  other_user_id: string | null;
  other_username: string | null;
  other_display_name: string | null;
  other_avatar_url: string | null;
}

export interface ChatMessage {
  id: string;
  conversation_id: string;
  sender_id: string;
  body: string | null;
  media_url: string | null;
  created_at: string;
  clientStatus?: 'sending' | 'failed';
  localPreviewUrl?: string;
  pendingBlob?: Blob;
}

export interface ChatMemberProfile {
  user_id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
}

export interface ClassItem {
  id: string;
  name: string;
  description: string | null;
  cover_url: string | null;
  created_by: string;
  conversation_id: string | null;
  member_count: number;
  is_member: boolean;
}

export interface ClassMemberItem {
  user_id: string;
  role: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
}

export interface SignUpFormData {
  email: string;
  password: string;
  confirmPassword: string;
  displayName: string;
  username: string;
  dateOfBirth: string;
  county: string;
  isAdult: boolean;
  relationId: string;
  relationOption: RelationOption | null;
  avatarBlob: Blob | null;
  avatarPreviewUrl: string | null;
  countryCode: string;
  phoneRaw: string;
  phoneNormalized: string;
  sameAsPhone: boolean;
  whatsappCountryCode: string;
  whatsappRaw: string;
  whatsappNormalized: string;
  whatsappVisibility: WhatsappVisibility;
  agreedToTerms: boolean;
}

export interface ChallengeStatus {
  id: string;
  title: string;
  description: string;
  category: string;
  difficulty: number;
  xp: number;
  adult_only: boolean;
  completed: boolean;
  completions_count: number;
}

export interface ChallengeSubmissionRow {
  challenge_id: string;
  user_id?: string;
  post_id?: string | null;
  note?: string | null;
  created_at: string;
}

export interface LeaderboardEntry {
  pos: number;
  user_id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  points: number;
  xp?: number;
}

export interface GameItem {
  id: string;
  name: string;
  description: string;
  icon: string | null;
  best_score?: number | null;
}

export type GamePromptKind = 'truth' | 'dare' | 'wyr' | 'emoji' | 'sheng';

export interface GamePromptItem {
  id: string;
  game_id: string;
  kind: GamePromptKind;
  prompt: string;
  options: string[] | null;
  answer: string | null;
}

export interface GameLeaderboardEntry {
  pos: number;
  user_id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  best_score: number;
}

export type DatingGender = 'man' | 'woman';
export type DatingIntent = 'relationship' | 'casual_dating' | 'friends_first' | 'not_sure';

export interface DatingProfile {
  user_id: string;
  is_active: boolean;
  gender: DatingGender;
  show_me: DatingGender[];
  intent: DatingIntent;
  headline: string;
  about: string;
  interests: string[];
  photos: string[];
  min_age: number;
  max_age: number;
  same_county_only: boolean;
}

export interface DatingCandidate {
  user_id: string;
  username: string;
  display_name: string;
  age_years: number;
  county: string | null;
  headline: string | null;
  about: string | null;
  interests: string[];
  photos: string[];
  intent: DatingIntent | string | null;
  avatar_url: string | null;
  super_liked_me: boolean;
}

export interface DatingMatch {
  match_id: string;
  convo: string;
  matched_at: string;
  other_id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  headline: string | null;
  photo: string | null;
  age_years: number | null;
}

export interface BlockedUserItem {
  blocked_id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
}


