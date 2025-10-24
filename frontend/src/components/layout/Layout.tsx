'use client';

import React, { useState } from 'react';
import Header from './Header';
import Sidebar from './Sidebar';

export interface LayoutProps {
  children: React.ReactNode;
  user?: {
    id: string;
    name: string;
    email: string;
    role: string;
    avatar?: string;
  } | null;
  showSidebar?: boolean;
}

const Layout: React.FC<LayoutProps> = ({
  children,
  user,
  showSidebar = !!user,
}) => {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const handleSidebarClose = () => {
    setSidebarOpen(false);
  };

  return (
    <div className="min-h-screen bg-background">
      <Header user={user} />

      <div className="flex">
        {showSidebar && user && (
          <>
            <Sidebar
              user={user}
              isOpen={sidebarOpen}
              onClose={handleSidebarClose}
            />
            {/* Mobile sidebar trigger */}
            <div className="lg:hidden fixed bottom-4 left-4 z-40">
              <button
                onClick={() => setSidebarOpen(true)}
                className="bg-primary text-primary-foreground p-3 rounded-full shadow-lg"
              >
                <svg
                  className="h-6 w-6"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M4 6h16M4 12h16M4 18h16"
                  />
                </svg>
              </button>
            </div>
          </>
        )}

        <main
          className={`flex-1 ${
            showSidebar && user ? 'lg:ml-64' : ''
          } min-h-[calc(100vh-4rem)]`}
        >
          <div className="container mx-auto px-4 py-6">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
};

export default Layout;