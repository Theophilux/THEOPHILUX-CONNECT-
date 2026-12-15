import { Users, X } from 'lucide-react';
import { motion } from 'motion/react';
import { useNavigate } from 'react-router-dom';
import type { ChatMemberProfile } from '../lib/types';
import { Avatar } from './Avatar';

interface GroupInfoSheetProps {
  open: boolean;
  title: string;
  members: ChatMemberProfile[];
  onClose: () => void;
}

export function GroupInfoSheet({ open, title, members, onClose }: GroupInfoSheetProps) {
  const navigate = useNavigate();

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Group info"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 backdrop-blur-sm"
    >
      <motion.div
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        exit={{ y: '100%' }}
        transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
        onClick={(e) => e.stopPropagation()}
        className="flex h-[72dvh] w-full max-w-[480px] flex-col rounded-t-3xl border-t border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] shadow-2xl"
      >
        <div className="border-b border-black/6 dark:border-white/8 px-4 pt-2.5 pb-4">
          <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-black/15 dark:bg-white/20" />
          <div className="flex items-center justify-between">
            <div className="w-10" aria-hidden="true" />
            <h2 className="font-display text-base font-bold truncate px-2">{title}</h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close group info"
              className="flex h-10 w-10 items-center justify-center rounded-full text-[#76768C] hover:bg-black/5 dark:hover:bg-white/10"
            >
              <X size={18} />
            </button>
          </div>
          <p className="mt-1 flex items-center justify-center gap-1.5 text-xs text-[#76768C] dark:text-[#9898B0] tabular-nums">
            <Users size={13} />
            <span>
              {members.length} {members.length === 1 ? 'member' : 'members'}
            </span>
          </p>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-2">
          {members.map((member) => (
            <button
              key={member.user_id}
              type="button"
              onClick={() => {
                onClose();
                navigate(`/profile/${member.user_id}`);
              }}
              className="flex min-h-[56px] w-full items-center gap-3 rounded-2xl border border-black/6 dark:border-white/8 px-3 py-2 text-left hover:bg-black/[0.03] dark:hover:bg-white/[0.04] cursor-pointer"
            >
              <Avatar
                src={member.avatar_url}
                name={member.display_name || member.username}
                size="md"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold">{member.display_name}</p>
                <p className="truncate text-xs text-[#76768C] dark:text-[#9898B0]">
                  @{member.username}
                </p>
              </div>
            </button>
          ))}
        </div>
      </motion.div>
    </div>
  );
}
