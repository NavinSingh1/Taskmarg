'use client';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { useSpace } from '@/hooks/space';
import { switchTheme } from '@/lib/motion';
import { Brand } from '@/components/ui/bits';
import { Flip } from '@/components/ui/flip';
import { Icon } from '@/components/ui/icon';
import { useNewTask } from './dialogs';
import { ProfileMenu } from './profile-menu';
import { Rail, type RailProps } from './rail';

/** Sidebar, top bar and phone navigation around every page of the app. */
export function Frame({ rail, onSearch, onMenu, banner, clock, children }: { rail: RailProps; onSearch: () => void; onMenu: () => void; banner?: ReactNode; /** The clock-in button. The website's pictures of the app leave it out. */ clock?: ReactNode; children: ReactNode }) {
  const { managed, project } = useSpace();
  const newTask = useNewTask();
  const { path, counts } = rail;
  const here = path[0] === 'projects' ? managed.find((p) => p.key === path[1]) : undefined;
  const add = () => newTask({ projectId: here && project(here.id)?.id });
  const tab = (to: string, icon: Parameters<typeof Icon>[0]['name'], label: string, news = 0) => (
    <Link href={`/app/${to}`} aria-current={path[0] === to ? 'page' : undefined}>{path[0] === to && <i className="mark" data-flip="mark2" />}{news > 0 && <i className="pip" />}<Icon name={icon} />{label}</Link>
  );
  return (
    <div className="shell">
      <Rail {...rail} />
      <div className="content">
        <div className="bar">
          <button className="find" onClick={onSearch}><Icon name="search" />Search tasks and projects<kbd>Ctrl K</kbd></button>
          <button className="btn ghost icon push" onClick={(e) => switchTheme(e.currentTarget)} aria-label="Switch light or dark"><Icon name="moon" /></button>
          {clock}
          {managed.length > 0 && <button className="btn main" onClick={add}><Icon name="plus" />New task</button>}
          <ProfileMenu />
        </div>
        <div className="mtop">
          <button onClick={onMenu} aria-label="Open menu"><Icon name="menu" /></button>
          <Link href="/app/home" aria-label="Taskmarg, home"><Brand /></Link>
          <Link className="push ic" href="/app/chat" aria-label={`Chat${counts.chat ? `, ${counts.chat} new` : ''}`}><Icon name="chat" />{counts.chat > 0 && <i className="pip" />}</Link>
          <button onClick={onSearch} aria-label="Search"><Icon name="search" /></button>
          <ProfileMenu />
        </div>
        {banner}
        <main className="page">{children}</main>
      </div>
      <Flip>
        <nav className="bottom" aria-label="Main, phone">
          {tab('home', 'home', 'Home')}{tab('tasks', 'check', 'My Tasks')}
          {managed.length > 0 ? <button className="plus" onClick={add} aria-label="New task"><Icon name="plus" /></button> : tab('chat', 'chat', 'Chat', counts.chat)}
          {tab('projects', 'folder', 'Projects')}{tab('inbox', 'inbox', 'Inbox', counts.inbox)}
        </nav>
      </Flip>
    </div>
  );
}
