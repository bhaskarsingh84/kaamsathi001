import { Headphones, Info, Mail, Phone, ShieldCheck, Tag, X } from 'lucide-react';
import { APP_VERSION, type Lang } from '../shared/contracts.ts';
import { getTranslation } from '../shared/i18n.ts';

export type InfoModalType = 'support' | 'about' | 'version' | null;

interface InfoMenuModalsProps {
  lang: Lang;
  activeModal: InfoModalType;
  onClose: () => void;
  onNavigateRequests: () => void;
}

export function InfoMenuModals({
  lang,
  activeModal,
  onClose,
  onNavigateRequests,
}: InfoMenuModalsProps) {
  if (!activeModal) return null;
  const t = getTranslation(lang);

  return (
    <div
      className="fixed inset-0 z-50 bg-[#152720]/60 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="bg-white border border-[#e5e6df] rounded-2xl w-full max-w-lg p-6 sm:p-7 relative"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute right-4 top-4 w-8 h-8 rounded-full bg-[#f0eee8] grid place-items-center text-[#172b26] hover:bg-[#e5e6df]"
        >
          <X className="w-4 h-4" />
        </button>

        {activeModal === 'support' && (
          <div className="space-y-4">
            <div className="flex items-center gap-2.5 text-[#176b50]">
              <Headphones className="w-5 h-5" />
              <h2 className="text-xl font-bold text-[#172b26]">{t.navSupport24x7}</h2>
            </div>
            <p className="text-sm text-[#5e6d67] leading-relaxed">
              Round-the-clock assistance for Gurugram Customers and Service Professionals regarding work requests, assignments, profile verification, and safety.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl bg-[#f7f6f2] border border-[#e5e6df] p-4 space-y-1">
                <span className="inline-flex items-center gap-1.5 font-semibold text-[#172b26]">
                  <Phone className="w-3.5 h-3.5 text-[#176b50]" />
                  <span>24X7 Helpline (Gurugram)</span>
                </span>
                <p className="font-mono-tabular font-semibold text-[#176b50]">+91 124 400 2407</p>
                <p className="text-[#5e6d67]">Available 24 hours · 7 days</p>
              </div>
              <div className="rounded-xl bg-[#f7f6f2] border border-[#e5e6df] p-4 space-y-1">
                <span className="inline-flex items-center gap-1.5 font-semibold text-[#172b26]">
                  <Mail className="w-3.5 h-3.5 text-[#176b50]" />
                  <span>Support Desk Email</span>
                </span>
                <p className="font-mono-tabular font-semibold text-[#176b50]">support@kaamsaathi.in</p>
                <p className="text-[#5e6d67]">Priority response within 2 hours</p>
              </div>
            </div>
            <div className="rounded-xl bg-[#f7f6f2] p-4 text-xs text-[#5e6d67] space-y-1.5">
              <p className="font-semibold text-[#172b26]">Quick Help Guide</p>
              <p>· Open requests can be cancelled or tagged & assigned directly in Customer Hub.</p>
              <p>· Cancelled requests can be re-opened by the customer at any time.</p>
              <p>· Assigned Service Professionals can mark jobs Complete once finished.</p>
            </div>
          </div>
        )}

        {activeModal === 'about' && (
          <div className="space-y-4">
            <div className="flex items-center gap-2.5 text-[#176b50]">
              <Info className="w-5 h-5" />
              <h2 className="text-xl font-bold text-[#172b26]">{t.navAboutUs} · {t.brand}</h2>
            </div>
            <p className="text-sm text-[#5e6d67] leading-relaxed">
              KaamSaathi connects households and businesses in Gurugram directly with trusted local Service Professionals—electricians, plumbers, painters, carpenters, cooks, drivers, and care staff.
            </p>
            <div className="space-y-2.5 text-xs text-[#5e6d67]">
              <div className="rounded-xl bg-[#f7f6f2] p-3.5 flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-[#176b50] shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-[#172b26]">Verified Work Portfolios</p>
                  <p>Every Service Professional showcases real photos of finished work, years of experience, and verified customer reviews.</p>
                </div>
              </div>
              <div className="rounded-xl bg-[#f7f6f2] p-3.5 flex items-start gap-2.5">
                <Tag className="w-4 h-4 text-[#176b50] shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-[#172b26]">Direct 1-to-1 Coordination</p>
                  <p>Post an Open request, communicate 1-to-1 with responding Service Professionals, tag & assign your chosen professional, and track completion.</p>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onNavigateRequests();
              }}
              className="px-4 py-2.5 rounded-xl bg-[#176b50] text-white text-xs font-semibold hover:bg-[#135942]"
            >
              Browse Open Requests
            </button>
          </div>
        )}

        {activeModal === 'version' && (
          <div className="space-y-4">
            <div className="flex items-center gap-2.5 text-[#176b50]">
              <Tag className="w-5 h-5" />
              <h2 className="text-xl font-bold text-[#172b26]">{t.navVersion}</h2>
            </div>
            <div className="rounded-xl bg-[#f7f6f2] border border-[#e5e6df] p-4 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-[#5e6d67]">Application</span>
                <span className="font-bold text-[#172b26]">KaamSaathi Web Portal</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#5e6d67]">Version</span>
                <span className="font-mono-tabular font-bold text-[#176b50]">v{APP_VERSION}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#5e6d67]">Languages</span>
                <span className="font-semibold text-[#172b26]">English & हिन्दी (Bilingual)</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#5e6d67]">Request Workflow</span>
                <span className="font-semibold text-[#172b26]">Open · Assigned · Complete · Cancelled</span>
              </div>
            </div>
            <div className="flex items-center justify-between text-xs pt-1">
              <a
                href="/api/docs"
                target="_blank"
                rel="noreferrer"
                className="font-semibold text-[#176b50] hover:underline"
              >
                Open API Docs (/api/docs)
              </a>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg bg-[#f0eee8] text-[#172b26] font-semibold hover:bg-[#e5e6df]"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
