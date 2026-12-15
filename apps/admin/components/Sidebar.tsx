'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Menu, X, ChevronDown, Settings, Blocks,
  PanelLeftClose, PanelLeftOpen, LogOut, Search, MessageCircle,
} from 'lucide-react';
import InventoryFinderModal from '@/components/InventoryFinderModal';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useTransition } from 'react';
import { cn } from '@/lib/utils';
import { signOut } from '@/actions/auth';
import { canAccessMenu } from '@/lib/roles';
import { isMenuModuleEnabled } from '@/lib/modules';
import { allNavGroups } from '@/lib/navGroups';
import { Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip';
import { useGlobalSearch } from '@/lib/globalSearchStore';
import { useChatWidget } from '@/lib/chatWidgetStore';
import type { UserRole, MenuAccessRule } from '@/lib/roles';
import type { NavGroup } from '@/lib/navGroups';
import { confirmDialog } from '@/lib/confirmDialog';

// 접힌 사이드바에 커서를 올렸을 때 — 스치는 정도로는 열리지 않고, 살짝 벗어나도 바로 닫히지 않게
const PEEK_OPEN_DELAY = 200;
const PEEK_CLOSE_DELAY = 250;

interface Props {
  role: UserRole;
  menuRules?: MenuAccessRule[];
  departmentLabels?: Record<string, string>;
  positionLabels?: Record<string, string>;
  superAdminMinLevel?: number;
  enabledModules?: string[];
  userName?: string;
  attendanceManager?: boolean;
  expenseManager?: boolean;
}

export default function Sidebar({ role, menuRules, departmentLabels = {}, positionLabels = {}, superAdminMinLevel, enabledModules, userName = '사용자', attendanceManager = false, expenseManager = false }: Props) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [peeking, setPeeking] = useState(false); // 접어둔 상태에서 커서를 올려 잠깐 펼친 것
  const mini = sidebarCollapsed && !peeking;
  const peekTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [isPending, startTransition] = useTransition();
  const [finderOpen, setFinderOpen] = useState(false);
  const openGlobalSearch = useGlobalSearch((s) => s.setOpen);
  const { open: chatOpen, openWidget, closeWidget, unreadMentions } = useChatWidget();
  const navRef = useRef<HTMLElement>(null);
  const tabRef = useRef<HTMLSpanElement>(null);

  function schedulePeek(next: boolean) {
    if (peekTimer.current) clearTimeout(peekTimer.current);
    peekTimer.current = setTimeout(() => setPeeking(next), next ? PEEK_OPEN_DELAY : PEEK_CLOSE_DELAY);
  }
  useEffect(() => () => { if (peekTimer.current) clearTimeout(peekTimer.current); }, []);

  function setPinned(open: boolean) {
    if (peekTimer.current) clearTimeout(peekTimer.current);
    setPeeking(false);
    setSidebarCollapsed(!open);
  }

  async function handleSignOut() {
    if (!await confirmDialog('로그아웃하시겠습니까?')) return;
    startTransition(() => signOut());
  }

  // 메뉴 노출 조건: ① 모듈 ON(워크스페이스가 그 기능을 씀) + ② RBAC 권한 OK(이 유저가 접근 가능)
  const navGroups = useMemo(() => {
    return allNavGroups
      .map((group) => ({
        ...group,
        items: group.items.filter(
          (item) =>
            isMenuModuleEnabled(item.href, enabledModules) &&
            canAccessMenu(item.href, role, menuRules, superAdminMinLevel) &&
            (!item.managerOnly ||
              (item.managerOnly === 'attendance' ? attendanceManager : expenseManager)),
        ),
      }))
      .filter((group) => group.items.length > 0);
  }, [role, menuRules, superAdminMinLevel, enabledModules, attendanceManager, expenseManager]);

  function isActive(href: string, exact?: boolean) {
    if (exact) return pathname === href;
    return pathname === href || pathname.startsWith(href + '/');
  }

  function isGroupActive(group: NavGroup) {
    return group.items.some((item) => isActive(item.href, item.exact));
  }

  // 흰 탭은 하나뿐이므로, 여러 메뉴가 걸리면(/expenses, /expenses/finance) 가장 구체적인 경로만 활성으로 본다
  const activeItem = navGroups
    .flatMap((group) => group.items)
    .filter((item) => isActive(item.href, item.exact))
    .sort((a, b) => b.href.length - a.href.length)[0];
  const settingsActive = isActive('/settings');
  const currentLabel = settingsActive ? '설정' : activeItem?.label;

  // 활성 메뉴 위치로 흰 탭을 이동 — 그룹 접기·사이드바 접기로 높이가 바뀌어도 따라간다
  useLayoutEffect(() => {
    const nav = navRef.current;
    const tab = tabRef.current;
    if (!nav || !tab) return;

    function moveTab() {
      const link = nav!.querySelector<HTMLElement>('[aria-current="page"]');
      if (!link) {
        tab!.style.opacity = '0';
        delete nav!.dataset.tab;
        return;
      }
      tab!.style.opacity = '1';
      tab!.style.height = `${link.offsetHeight}px`;
      tab!.style.transform = `translateY(${link.offsetTop}px)`;
      nav!.dataset.tab = 'ready';
    }

    moveTab();
    const observer = new ResizeObserver(moveTab);
    observer.observe(nav);
    return () => observer.disconnect();
  }, [activeItem?.href, mini, navGroups]);

  // 아래쪽 메뉴로 들어왔을 때 현재 위치가 가려져 있으면 보이는 곳까지 스크롤
  useLayoutEffect(() => {
    const scroller = navRef.current?.parentElement;
    const link = navRef.current?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!scroller || !link) return;
    const margin = 24;
    const top = link.offsetTop - margin;
    const bottom = link.offsetTop + link.offsetHeight + margin;
    if (top < scroller.scrollTop) scroller.scrollTo({ top });
    else if (bottom > scroller.scrollTop + scroller.clientHeight) scroller.scrollTo({ top: bottom - scroller.clientHeight });
  }, [activeItem?.href, sidebarCollapsed]);

  function toggleGroup(label: string) {
    setCollapsed((prev) => ({ ...prev, [label]: !prev[label] }));
  }

  const positionLabel = positionLabels[role.position] ?? role.position;
  const departmentLabel = departmentLabels[role.department] ?? role.department;

  // 접힌 상태의 이름표. 감싸는 구조는 항상 같게 둔다 — 펼쳐지는 순간 버튼이 다시 만들어지면 누르던 클릭이 사라진다.
  // 커서를 올리면 사이드바가 먼저 펼쳐지므로 이름표는 주로 키보드 이동용이다.
  function withTooltip(content: React.ReactNode, label: string, mini: boolean) {
    return (
      <Tooltip delayDuration={600}>
        <TooltipTrigger asChild>{content}</TooltipTrigger>
        {mini && <TooltipContent side="right" sideOffset={8}>{label}</TooltipContent>}
      </Tooltip>
    );
  }

  function itemClass(mini: boolean, desktop: boolean) {
    return cn(
      'relative z-[1] flex items-center gap-3 text-sm font-medium whitespace-nowrap transition-colors duration-200',
      'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-sky-300',
      mini && 'h-9 w-10 justify-center rounded-full',
      !mini && desktop && 'h-9 w-full rounded-l-full px-3 text-left',
      !mini && !desktop && 'h-11 w-full rounded-xl px-3 text-left',
    );
  }
  const idleClass = 'text-blue-50/90 hover:bg-white/10 hover:text-white';

  // 렌더 중 컴포넌트 생성 방지(react-hooks/static-components) — JSX 헬퍼 함수로 호출
  // 접힘·펼침에서 각 메뉴의 세로 위치가 같아야 한다 (커서 아래에서 메뉴가 바뀌지 않게)
  const renderNavLinks = (desktop: boolean) => {
    const mini = desktop && sidebarCollapsed && !peeking;
    return (
      <nav
        ref={desktop ? navRef : undefined}
        className={cn('sidebar-nav relative flex flex-col', !desktop && 'p-3', desktop && 'pb-4')}
      >
        {desktop && <span ref={tabRef} aria-hidden className={cn('sidebar-tab', mini && 'sidebar-tab-mini')} />}
        {navGroups.map((group) => {
          const groupActive = isGroupActive(group);
          const isCollapsed = collapsed[group.label] && !groupActive;

          return (
            <div key={group.label} className="mb-1.5">
              {mini && (
                <div aria-hidden className="flex h-7 items-center px-2.5">
                  <span className="h-px w-full bg-white/15" />
                </div>
              )}
              {!mini && (
                <button
                  onClick={() => toggleGroup(group.label)}
                  className={cn(
                    'flex h-7 w-full items-center justify-between rounded-md px-3 text-xs font-medium transition-colors whitespace-nowrap',
                    groupActive ? 'text-white' : 'text-blue-200/80 hover:text-white',
                  )}
                >
                  {group.label}
                  <ChevronDown
                    size={14}
                    className={cn(
                      'transition-transform',
                      isCollapsed && '-rotate-90',
                    )}
                  />
                </button>
              )}
              {!isCollapsed && (
                <div className="flex flex-col gap-0.5">
                  {group.label === '물류관리' && withTooltip(
                    <button
                      onClick={() => { setFinderOpen(true); setOpen(false); }}
                      aria-label="재고 위치 찾기"
                      className={cn(itemClass(mini, desktop), idleClass)}
                    >
                      <Search size={18} />
                      {!mini && '재고 위치 찾기'}
                    </button>,
                    '재고 위치 찾기',
                    mini,
                  )}
                  {group.items.map(({ href, label, icon: Icon, external }) => {
                    if (external) {
                      return (
                        <div key={href}>
                          {withTooltip(
                            <a
                              href={href}
                              target="_blank"
                              rel="noreferrer"
                              onClick={() => setOpen(false)}
                              aria-label={label}
                              className={cn(itemClass(mini, desktop), 'text-sky-300 hover:bg-white/10')}
                            >
                              <Icon size={18} />
                              {!mini && label}
                            </a>,
                            label,
                            mini,
                          )}
                        </div>
                      );
                    }
                    const active = activeItem?.href === href;
                    return (
                      <div key={href}>
                        {withTooltip(
                          <Link
                            href={href}
                            onClick={() => setOpen(false)}
                            aria-label={label}
                            aria-current={active ? 'page' : undefined}
                            className={cn(
                              itemClass(mini, desktop),
                              active ? 'sidebar-active font-semibold text-sidebar' : idleClass,
                            )}
                          >
                            <Icon size={18} />
                            {!mini && label}
                          </Link>,
                          label,
                          mini,
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>
    );
  };

  const renderBottomNav = (desktop: boolean) => {
    const mini = desktop && sidebarCollapsed && !peeking;
    return (
      <div className={cn('flex flex-col gap-2 border-t border-white/10 pt-2', !desktop && 'p-3')}>
        {withTooltip(
          <Link
            href="/settings"
            onClick={() => setOpen(false)}
            aria-label="설정"
            aria-current={settingsActive ? 'page' : undefined}
            className={cn(
              itemClass(mini, desktop),
              settingsActive ? 'bg-white font-semibold text-sidebar' : idleClass,
            )}
          >
            <Settings size={18} />
            {!mini && '설정'}
          </Link>,
          '설정',
          mini,
        )}
        {!mini && (
          <div className={cn('flex items-center gap-2.5 rounded-2xl bg-white/10 p-2', desktop && 'mr-2.5')}>
            <span className="grid h-8 w-8 flex-shrink-0 place-items-center rounded-full bg-sky-400 text-sm font-bold text-sidebar">
              {userName.charAt(0)}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-white">{userName}</p>
              <p className="truncate text-xs text-blue-200/80">
                {positionLabel} / {departmentLabel}
              </p>
            </div>
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  onClick={handleSignOut}
                  disabled={isPending}
                  aria-label="로그아웃"
                  className="flex-shrink-0 rounded-lg p-1.5 text-blue-200 transition-colors hover:bg-white/10 hover:text-white"
                >
                  <LogOut size={16} />
                </button>
              </TooltipTrigger>
              <TooltipContent side="right" sideOffset={8}>로그아웃</TooltipContent>
            </Tooltip>
          </div>
        )}
        {mini && (
          <Tooltip delayDuration={600}>
            <TooltipTrigger asChild>
              <button
                onClick={handleSignOut}
                disabled={isPending}
                aria-label="로그아웃"
                className="my-1.5 grid h-10 w-10 place-items-center rounded-full bg-sky-400 text-sm font-bold text-sidebar transition-opacity hover:opacity-90"
              >
                {userName.charAt(0)}
              </button>
            </TooltipTrigger>
            <TooltipContent side="right" sideOffset={8}>
              {userName} · {positionLabel} / {departmentLabel} · 클릭하여 로그아웃
            </TooltipContent>
          </Tooltip>
        )}
      </div>
    );
  };

  // 채팅 바로가기 — 어느 화면에서든 미니 채팅창을 열고 닫는다 (채팅 화면에서는 이미 열려 있으므로 활성 표시만)
  const chatEnabled = isMenuModuleEnabled('/chat', enabledModules);
  const onChatPage = isActive('/chat');
  const chatActive = chatOpen || onChatPage;
  const chatLabel = unreadMentions > 0 ? `채팅, 안 읽은 멘션 ${unreadMentions}개` : '채팅';
  function toggleChat() {
    if (onChatPage) return;
    if (chatOpen) closeWidget();
    else openWidget();
  }
  const chatBadge = unreadMentions > 0 && (
    <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold leading-none text-white">
      {unreadMentions > 9 ? '9+' : unreadMentions}
    </span>
  );

  return (
    <>
      {/* 모바일 상단바 */}
      <div className="fixed top-0 left-0 right-0 z-40 flex h-14 items-center justify-between bg-sidebar px-4 text-white md:hidden">
        <span className="flex items-center gap-2 font-bold">
          <span className="grid h-7 w-7 place-items-center rounded-full border border-white/25 bg-white/15">
            <Blocks className="h-3.5 w-3.5" />
          </span>
          Flexible
        </span>
        <div className="-mr-2 flex items-center">
          <button onClick={() => openGlobalSearch(true)} aria-label="검색" className="grid h-11 w-11 place-items-center">
            <Search size={20} />
          </button>
          <button onClick={() => setOpen(!open)} aria-label={open ? '메뉴 닫기' : '메뉴 열기'} className="grid h-11 w-11 place-items-center">
            {open ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </div>

      {/* 모바일 드로어 */}
      {open && (
        <div
          className="fixed inset-0 z-30 bg-black/40 md:hidden"
          onClick={() => setOpen(false)}
        >
          <div
            className="sidebar-surface absolute left-0 top-14 bottom-0 flex w-64 flex-col shadow-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex-1 overflow-y-auto">{renderNavLinks(false)}</div>
            {renderBottomNav(false)}
          </div>
        </div>
      )}

      {/* 데스크톱 사이드바 — 바깥 틀이 자리를 잡고, 잠깐 펼칠 때는 본문을 밀지 않고 위에 겹친다 */}
      <div className={cn(
        'relative z-30 my-3 ml-3 hidden flex-shrink-0 transition-[width] duration-300 ease-out md:block',
        sidebarCollapsed ? 'w-16' : 'w-64',
      )}>
        <aside
          onPointerEnter={(e) => { if (e.pointerType === 'mouse' && sidebarCollapsed) schedulePeek(true); }}
          onPointerLeave={(e) => { if (e.pointerType === 'mouse' && sidebarCollapsed) schedulePeek(false); }}
          className={cn(
            'sidebar-surface absolute inset-y-0 left-0 overflow-hidden rounded-[28px] transition-[width,box-shadow] duration-300 ease-out',
            mini ? 'w-16' : 'w-64',
            peeking ? 'shadow-2xl' : 'shadow-xl shadow-sidebar/20',
          )}
        >
          {/* 안쪽 폭은 고정 — 바깥 폭이 늘어나는 동안 내용이 찌그러지지 않는다 */}
          <div className={cn('flex h-full', mini ? 'w-16' : 'w-64')}>
            <div className={cn('flex min-w-0 flex-1 flex-col py-3', mini ? 'px-3' : 'pl-2.5')}>
              <div className={cn('flex items-center gap-2.5 pb-3', !mini && 'pl-0.5')}>
                {sidebarCollapsed ? (
                  <Tooltip delayDuration={600}>
                    <TooltipTrigger asChild>
                      <button
                        onClick={() => setPinned(true)}
                        aria-label="사이드바 펼쳐두기"
                        className="grid h-10 w-10 flex-shrink-0 place-items-center rounded-full border border-white/25 bg-white/15 text-white transition-colors hover:bg-white/25"
                      >
                        <PanelLeftOpen size={18} />
                      </button>
                    </TooltipTrigger>
                    <TooltipContent side="right" sideOffset={8}>사이드바 펼쳐두기</TooltipContent>
                  </Tooltip>
                ) : (
                  <span className="grid h-10 w-10 flex-shrink-0 place-items-center rounded-full border border-white/25 bg-white/15 text-white">
                    <Blocks className="h-[18px] w-[18px]" />
                  </span>
                )}
                {!mini && <span className="text-lg font-bold tracking-tight text-white">Flexible</span>}
              </div>
              {sidebarCollapsed && (
                <div className={cn('flex flex-col gap-0.5 pb-1', !mini && 'pr-2')}>
                  {withTooltip(
                    <button
                      onClick={() => openGlobalSearch(true)}
                      aria-label="검색"
                      className={cn(itemClass(mini, true), idleClass, 'rounded-full')}
                    >
                      <Search size={18} />
                      {!mini && '검색'}
                    </button>,
                    '검색 (⌘K)',
                    mini,
                  )}
                  {chatEnabled && withTooltip(
                    <button
                      onClick={toggleChat}
                      aria-label={chatLabel}
                      aria-pressed={chatActive}
                      className={cn(itemClass(mini, true), chatActive ? 'bg-sky-400 text-sidebar' : idleClass, 'rounded-full')}
                    >
                      <MessageCircle size={18} />
                      {!mini && <span className="flex-1">채팅</span>}
                      {chatBadge && <span className={cn(mini && 'absolute -top-1 -right-1')}>{chatBadge}</span>}
                    </button>,
                    chatLabel,
                    mini,
                  )}
                </div>
              )}
              <div className="no-scrollbar min-h-0 w-full flex-1 overflow-x-hidden overflow-y-auto">
                {renderNavLinks(true)}
              </div>
              {renderBottomNav(true)}
            </div>

            {/* 흰 레일 — 활성 탭이 이어지는 면. 검색·채팅·접기와 현재 메뉴 이름 (접어둔 상태에서는 왼쪽 줄에 있으므로 이름만) */}
            {!mini && (
              <div className="flex w-12 flex-shrink-0 flex-col items-center gap-2 bg-white py-3.5">
                {!sidebarCollapsed && (
                  <>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <button
                          onClick={() => openGlobalSearch(true)}
                          aria-label="검색"
                          className="grid h-9 w-9 place-items-center rounded-xl bg-blue-600 text-white transition-colors hover:bg-blue-700"
                        >
                          <Search size={17} />
                        </button>
                      </TooltipTrigger>
                      <TooltipContent side="right" sideOffset={8}>검색 (⌘K)</TooltipContent>
                    </Tooltip>
                    {chatEnabled && (
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <button
                            onClick={toggleChat}
                            aria-label={chatLabel}
                            aria-pressed={chatActive}
                            className={cn(
                              'relative grid h-9 w-9 place-items-center rounded-xl transition-colors',
                              chatActive ? 'bg-blue-100 text-blue-700' : 'bg-gray-100 text-gray-600 hover:bg-gray-200 hover:text-gray-900',
                            )}
                          >
                            <MessageCircle size={17} />
                            {chatBadge && <span className="absolute -top-1 -right-1">{chatBadge}</span>}
                          </button>
                        </TooltipTrigger>
                        <TooltipContent side="right" sideOffset={8}>{chatLabel}</TooltipContent>
                      </Tooltip>
                    )}
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <button
                          onClick={() => setPinned(false)}
                          aria-label="사이드바 접기"
                          className="grid h-9 w-9 place-items-center rounded-xl bg-gray-100 text-gray-600 transition-colors hover:bg-gray-200 hover:text-gray-900"
                        >
                          <PanelLeftClose size={17} />
                        </button>
                      </TooltipTrigger>
                      <TooltipContent side="right" sideOffset={8}>사이드바 접기</TooltipContent>
                    </Tooltip>
                  </>
                )}
                {currentLabel && (
                  <span aria-hidden className="mt-auto text-xs text-gray-400 [writing-mode:vertical-rl]">{currentLabel}</span>
                )}
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* 모바일 top padding 확보 */}
      <div className="md:hidden h-14 w-0 flex-shrink-0" />

      {/* 재고 위치 찾기 모달 */}
      <InventoryFinderModal open={finderOpen} onOpenChange={setFinderOpen} />
    </>
  );
}
