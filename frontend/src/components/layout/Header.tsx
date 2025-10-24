'use client';

import React from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/Button';
import { storage } from '@/lib/utils';
import { User, LogOut, BookOpen, Home } from 'lucide-react';

export interface HeaderProps {
  user?: {
    id: string;
    name: string;
    email: string;
    role: string;
    avatar?: string;
  } | null;
}

const Header: React.FC<HeaderProps> = ({ user }) => {
  const handleSignOut = () => {
    storage.remove('token');
    storage.remove('user');
    window.location.href = '/auth/signin';
  };

  return (
    <header className="sticky top-0 z-50 w-full border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="container flex h-16 items-center justify-between">
        {/* Logo */}
        <Link href="/" className="flex items-center space-x-2">
          <BookOpen className="h-6 w-6" />
          <span className="text-xl font-bold">AI Training Platform</span>
        </Link>

        {/* Navigation */}
        <nav className="hidden md:flex items-center space-x-6">
          <Link
            href="/dashboard"
            className="text-sm font-medium hover:text-primary transition-colors flex items-center space-x-1"
          >
            <Home className="h-4 w-4" />
            <span>Dashboard</span>
          </Link>
          <Link
            href="/courses"
            className="text-sm font-medium hover:text-primary transition-colors"
          >
            Courses
          </Link>
          <Link
            href="/progress"
            className="text-sm font-medium hover:text-primary transition-colors"
          >
            Progress
          </Link>
          {user?.role === 'INSTRUCTOR' && (
            <Link
              href="/instructor"
              className="text-sm font-medium hover:text-primary transition-colors"
            >
              Instructor
            </Link>
          )}
          {user?.role === 'ADMIN' && (
            <Link
              href="/admin"
              className="text-sm font-medium hover:text-primary transition-colors"
            >
              Admin
            </Link>
          )}
        </nav>

        {/* User Menu */}
        <div className="flex items-center space-x-4">
          {user ? (
            <>
              <div className="hidden md:flex items-center space-x-2">
                <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center">
                  <User className="h-4 w-4" />
                </div>
                <span className="text-sm font-medium">{user.name}</span>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={handleSignOut}
                className="flex items-center space-x-1"
              >
                <LogOut className="h-4 w-4" />
                <span className="hidden md:inline">Sign Out</span>
              </Button>
            </>
          ) : (
            <div className="flex items-center space-x-2">
              <Button variant="outline" size="sm" asChild>
                <Link href="/auth/signin">Sign In</Link>
              </Button>
              <Button size="sm" asChild>
                <Link href="/auth/signup">Sign Up</Link>
              </Button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};

export default Header;