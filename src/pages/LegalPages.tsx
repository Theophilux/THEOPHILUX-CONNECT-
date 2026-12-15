import { ArrowLeft, ShieldCheck, FileText } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { MobileShell } from '../components/MobileShell';

export function TermsPage() {
  const navigate = useNavigate();

  return (
    <MobileShell>
      <div className="flex flex-1 flex-col px-6 pt-5 pb-10">
        <header className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate(-1)}
            aria-label="Go back"
            className="flex h-11 w-11 -ml-2 items-center justify-center rounded-full text-[#525266] dark:text-[#B4B4C7] hover:bg-black/5 dark:hover:bg-white/10"
          >
            <ArrowLeft size={20} />
          </button>
          <h1 className="font-display text-lg font-bold">Terms of Service</h1>
        </header>

        <main className="mt-6 space-y-5 text-sm leading-relaxed text-[#525266] dark:text-[#B4B4C7]">
          <div className="flex items-center gap-2.5 text-[#111118] dark:text-white font-semibold">
            <FileText size={18} className="text-[#EC4899]" />
            <span>Community Rules & Respect</span>
          </div>
          <p>
            Welcome to Theophilux Connect. By creating an account, you confirm you are at least 13
            years old and agree to keep things respectful, authentic, and safe for friends across
            Kenya.
          </p>
          <p>
            Be kind in chats and challenges, never share someone else&apos;s personal details
            without permission, and only upload photos you own or have permission to use.
          </p>
          <p className="text-xs text-[#76768C] dark:text-[#9898B0]">
            This is a placeholder Terms summary for Prompt 1. Full legal terms will be published
            before public launch.
          </p>
        </main>
      </div>
    </MobileShell>
  );
}

export function PrivacyPage() {
  const navigate = useNavigate();

  return (
    <MobileShell>
      <div className="flex flex-1 flex-col px-6 pt-5 pb-10">
        <header className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate(-1)}
            aria-label="Go back"
            className="flex h-11 w-11 -ml-2 items-center justify-center rounded-full text-[#525266] dark:text-[#B4B4C7] hover:bg-black/5 dark:hover:bg-white/10"
          >
            <ArrowLeft size={20} />
          </button>
          <h1 className="font-display text-lg font-bold">Privacy Policy</h1>
        </header>

        <main className="mt-6 space-y-5 text-sm leading-relaxed text-[#525266] dark:text-[#B4B4C7]">
          <div className="flex items-center gap-2.5 text-[#111118] dark:text-white font-semibold">
            <ShieldCheck size={18} className="text-[#7C3AED]" />
            <span>Your Numbers Stay Private</span>
          </div>
          <p>
            Your phone number and WhatsApp number are kept private by default. Nobody sees your
            WhatsApp number unless you explicitly choose &ldquo;Friends&rdquo; or
            &ldquo;Everyone&rdquo; in your privacy settings.
          </p>
          <p>
            We use your date of birth solely to confirm eligibility (13+) and ensure age-appropriate
            relation options (18+ protection).
          </p>
          <p className="text-xs text-[#76768C] dark:text-[#9898B0]">
            This is a placeholder Privacy Policy summary for Prompt 1. Full privacy documentation
            will be published before public launch.
          </p>
        </main>
      </div>
    </MobileShell>
  );
}
