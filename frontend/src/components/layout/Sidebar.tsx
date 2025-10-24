'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';
import {
  Home,
  BookOpen,
  TrendingUp,
  MessageSquare,
  Award,
  Settings,
  Users,
  FileText,
  BarChart3,
} from 'lucide-react';

export interface SidebarProps {
  user?: {
    id: string;
    name: string;
    email: string;
    role: string;
  } | null;
  isOpen?: boolean;
  onClose?: () => void;
}

const Sidebar: React.FC<SidebarProps> = ({ user, isOpen = true, onClose }) => {
  const pathname = usePathname();

  const studentNavItems = [
    {
      href: '/dashboard',
      label: 'Dashboard',
      icon: Home,
    },
    {
      href: '/courses',
      label: 'My Courses',
      icon: BookOpen,
    },
    {
      href: '/progress',
      label: 'Progress',
      icon: TrendingUp,
    },
    {
      href: '/chat',
      label: 'AI Chat',
      icon: MessageSquare,
    },
    {
      href: '/certificates',
      label: 'Certificates',
      icon: Award,
    },
    {
      href: '/settings',
      label: 'Settings',
      icon: Settings,
    },
  ];

  const instructorNavItems = [
    ...studentNavItems,
    {
      href: '/instructor/courses',
      label: 'My Courses',
      icon: FileText,
    },
    {
      href: '/instructor/students',
      label: 'Students',
      icon: Users,
    },
    {
      href: '/instructor/analytics',
      label: 'Analytics',
      icon: BarChart3,
    },
  ];

  const adminNavItems = [
    {
      href: '/admin/dashboard',
      label: 'Admin Dashboard',
      icon: Home,
    },
    {
      href: '/admin/users',
      label: 'Users',
      icon: Users,
    },
    {
      href: '/admin/courses',
      label: 'Courses',
      icon: BookOpen,
    },
    {
      href: '/admin/analytics',
      label: 'Analytics',
      icon: BarChart3,
    },
    {
      href: '/admin/settings',
      label: 'Settings',
      icon: Settings,
    },
  ];

  const navItems =
    user?.role === 'ADMIN'
      ? adminNavItems
      : user?.role === 'INSTRUCTOR'
      ? instructorNavItems
      : studentNavItems;

  if (!user) return null;

  return (
    <>
      {/* Mobile backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-40 lg:hidden"
          onClick={onClose}
        />
      )}

      {/* Sidebar */}
      <aside
        className={cn(
          'fixed left-0 top-0 z-50 h-screen w-64 bg-card border-r transform transition-transform duration-300 ease-in-out lg:translate-x-0 lg:static lg:inset-0',
          isOpen ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        <div className="flex flex-col h-full">
          {/* Header */}
          <div className="p-6 border-b">
            <h2 className="text-lg font-semibold">Menu</h2>
          </div>

          {/* Navigation */}
          <nav className="flex-1 p-4 space-y-2">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = pathname === item.href;

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    'flex items-center space-x-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-primary text-primary-foreground'
                      : 'text-muted-foreground hover:text-foreground hover:bg-accent'
                  )}
                  onClick={() => onClose?.()}
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          {/* Footer */}
          <div className="p-4 border-t">
            <div className="flex items-center space-x-3">
              <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center">
                <span className="text-xs font-medium">
                  {user.name.charAt(0).toUpperCase()}
                </span>
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium truncate">{user.name}</p>
                <p className="text-xs text-muted-foreground truncate">
                  {user.role}
                </p>
              </div>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
};

export default Sidebar;