import { useEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import type { Lang, UserProfile } from '../shared/contracts.ts';
import { formatRoleLabel, getTranslation } from '../shared/i18n.ts';
import type { InfoModalType } from './InfoMenuModals.tsx';
import { UserAvatar } from './UserAvatar.tsx';

export type ActiveTab = 'directory' | 'requests' | 'customer' | 'worker' | 'admin';

interface TopBarProps {
  lang: Lang;
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  user: UserProfile | null;
  authLoading: boolean;
  onSignIn: () => void;
  onOpenAccount: () => void;
  onOpenInfoModal: (modal: Exclude<InfoModalType, null>) => void;
}

export function TopBar({
  lang,
  activeTab,
  onSelectTab,
  user,
  authLoading,
  onSignIn,
  onOpenAccount,
  onOpenInfoModal,
}: TopBarProps) {
  const t = getTranslation(lang);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [menuOpen]);

  const navItems: { id: ActiveTab; label: string; visible: boolean }[] = [
    { id: 'directory', label: t.navProfessionals, visible: true },
    { id: 'requests', label: t.navRequests, visible: true },
    { id: 'customer', label: t.navCustomer, visible: true },
    { id: 'worker', label: t.navWorker, visible: true },
    { id: 'admin', label: t.navAdmin, visible: user?.role === 'admin' },
  ];

  return (
    <header className="sticky top-0 z-30 border-b border-[#e5e6df] bg-[#f7f6f2]/95 backdrop-blur-md">
      <div className="max-w-[1200px] mx-auto px-6 h-[72px] flex items-center justify-between gap-6">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => onSelectTab('directory')}
          className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#176b50]"
        >
          <span
            aria-hidden="true"
            className="w-8 h-8 rounded-lg bg-[#176b50] text-white grid place-items-center text-base font-bold"
          >
            क
          </span>
          <span className="text-lg font-bold tracking-tight text-[#172b26]">
            {t.brand}
          </span>
        </button>

        {/* Zone 2: Concise Single-Line Navigation Links + Menu */}
        <nav className="hidden lg:flex items-center gap-5" aria-label="Primary navigation">
          {navItems
            .filter((item) => item.visible)
            .map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={`text-sm font-semibold whitespace-nowrap shrink-0 pb-1 border-b-2 transition-colors ${
                    isActive
                      ? 'text-[#176b50] border-[#176b50]'
                      : 'text-[#5e6d67] border-transparent hover:text-[#172b26]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}

          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-expanded={menuOpen}
              className="inline-flex items-center gap-1 text-sm font-semibold text-[#5e6d67] hover:text-[#172b26] pb-1 whitespace-nowrap shrink-0"
            >
              <span>{t.navMore}</span>
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
            {menuOpen && (
              <div
                role="menu"
                className="absolute right-0 mt-2 w-56 rounded-xl bg-white border border-[#e5e6df] shadow-lg py-1.5 z-40"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onSelectTab('requests');
                  }}
                  className="w-full text-left px-4 py-2 text-xs font-semibold text-[#172b26] hover:bg-[#f7f6f2]"
                >
                  {t.navRequests}
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenInfoModal('support');
                  }}
                  className="w-full text-left px-4 py-2 text-xs font-semibold text-[#172b26] hover:bg-[#f7f6f2]"
                >
                  {t.navSupport24x7}
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenInfoModal('about');
                  }}
                  className="w-full text-left px-4 py-2 text-xs font-semibold text-[#172b26] hover:bg-[#f7f6f2]"
                >
                  {t.navAboutUs}
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenInfoModal('version');
                  }}
                  className="w-full text-left px-4 py-2 text-xs font-semibold text-[#172b26] hover:bg-[#f7f6f2]"
                >
                  {t.navVersion}
                </button>
              </div>
            )}
          </div>
        </nav>

        {/* Zone 3: Single Primary Action (Name + PIC + Role underneath) */}
        <div className="flex items-center shrink-0">
          {user ? (
            <button
              type="button"
              onClick={onOpenAccount}
              className="px-3 py-1.5 rounded-xl bg-white border border-[#e5e6df] hover:border-[#176b50] transition-colors text-left max-w-[230px]"
            >
              <span className="block text-xs font-bold text-[#172b26] truncate leading-tight">
                {user.name}
              </span>
              <span className="mt-0.5 flex items-center gap-1.5 text-[11px] font-medium text-[#176b50] truncate leading-tight">
                <UserAvatar name={user.name} photoUrl={user.photoUrl} size="xs" />
                <span className="truncate">{formatRoleLabel(user.role, lang)}</span>
              </span>
            </button>
          ) : (
            <button
              type="button"
              disabled={authLoading}
              onClick={onSignIn}
              className="px-4 py-2 rounded-xl bg-[#176b50] text-white text-xs font-semibold hover:bg-[#135942] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
            >
              {t.signIn}
            </button>
          )}
        </div>
      </div>

      {/* Mobile & tablet compact secondary navigation strip */}
      <nav
        className="lg:hidden border-t border-[#e5e6df] px-4 py-2 flex items-center gap-4 overflow-x-auto"
        aria-label="Mobile navigation"
      >
        {navItems
          .filter((item) => item.visible)
          .map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`text-xs font-semibold whitespace-nowrap shrink-0 py-1 ${
                  isActive ? 'text-[#176b50] underline underline-offset-4' : 'text-[#5e6d67]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        <button
          type="button"
          onClick={() => onOpenInfoModal('support')}
          className="text-xs font-semibold whitespace-nowrap shrink-0 py-1 text-[#5e6d67]"
        >
          {t.navSupport24x7}
        </button>
        <button
          type="button"
          onClick={() => onOpenInfoModal('about')}
          className="text-xs font-semibold whitespace-nowrap shrink-0 py-1 text-[#5e6d67]"
        >
          {t.navAboutUs}
        </button>
        <button
          type="button"
          onClick={() => onOpenInfoModal('version')}
          className="text-xs font-semibold whitespace-nowrap shrink-0 py-1 text-[#5e6d67]"
        >
          {t.navVersion}
        </button>
      </nav>
    </header>
  );
}

