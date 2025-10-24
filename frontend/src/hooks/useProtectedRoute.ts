'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth';

interface ProtectedRouteOptions {
  requiredRole?: string | string[];
  redirectTo?: string;
  requireEmailVerified?: boolean;
}

export function useProtectedRoute(options: ProtectedRouteOptions = {}) {
  const {
    requiredRole,
    redirectTo = '/login',
    requireEmailVerified = false,
  } = options;

  const { isAuthenticated, isLoading, user, hasRole, emailVerified } = useAuth();
  const router = useRouter();

  useEffect(() => {
    // If still loading, don't do anything yet
    if (isLoading) {
      return;
    }

    // If not authenticated, redirect to login
    if (!isAuthenticated) {
      // Store the intended URL for redirect after login
      if (typeof window !== 'undefined') {
        sessionStorage.setItem('intended_url', window.location.pathname);
      }
      router.push(redirectTo);
      return;
    }

    // Check email verification requirement
    if (requireEmailVerified && !emailVerified) {
      router.push('/verify-email');
      return;
    }

    // Check role requirements
    if (requiredRole && !hasRole(requiredRole)) {
      router.push('/unauthorized');
      return;
    }
  }, [
    isAuthenticated,
    isLoading,
    user,
    hasRole,
    emailVerified,
    requiredRole,
    redirectTo,
    requireEmailVerified,
    router,
  ]);

  // Return auth state for component to use
  return {
    isAuthenticated,
    isLoading,
    user,
    hasRole,
    emailVerified,
    isAuthorized: !requiredRole || hasRole(requiredRole),
    isEmailVerified: emailVerified,
  };
}

// HOC for protecting components
export function withAuth<P extends object>(
  Component: React.ComponentType<P>,
  options: ProtectedRouteOptions = {}
) {
  return function AuthenticatedComponent(props: P) {
    const authState = useProtectedRoute(options);

    // If still loading or not authorized, render loading or null
    if (authState.isLoading || !authState.isAuthenticated) {
      return (
        <div className="min-h-screen flex items-center justify-center">
          <div className="animate-spin rounded-full h-32 w-32 border-b-2 border-gray-900"></div>
        </div>
      );
    }

    // If not authorized due to role requirements
    if (!authState.isAuthorized) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-gray-50">
          <div className="text-center">
            <h1 className="text-4xl font-bold text-gray-900 mb-4">Access Denied</h1>
            <p className="text-gray-600 mb-8">
              You don't have permission to access this page.
            </p>
            <button
              onClick={() => window.history.back()}
              className="bg-blue-600 hover:bg-blue-700 text-white font-bold py-2 px-4 rounded"
            >
              Go Back
            </button>
          </div>
        </div>
      );
    }

    // If email verification required but not verified
    if (options.requireEmailVerified && !authState.isEmailVerified) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-gray-50">
          <div className="text-center">
            <h1 className="text-4xl font-bold text-gray-900 mb-4">Email Verification Required</h1>
            <p className="text-gray-600 mb-8">
              Please verify your email address to access this page.
            </p>
            <button
              onClick={() => window.location.href = '/verify-email'}
              className="bg-blue-600 hover:bg-blue-700 text-white font-bold py-2 px-4 rounded"
            >
              Verify Email
            </button>
          </div>
        </div>
      );
    }

    // If all checks pass, render the component
    return <Component {...props} />;
  };
}

// Custom hooks for specific role requirements
export function useAdminAuth() {
  return useProtectedRoute({ requiredRole: 'ADMIN' });
}

export function useInstructorAuth() {
  return useProtectedRoute({ requiredRole: ['INSTRUCTOR', 'ADMIN'] });
}

export function useStudentAuth() {
  return useProtectedRoute({ requiredRole: ['STUDENT', 'INSTRUCTOR', 'ADMIN'] });
}

export function useEmailVerifiedAuth() {
  return useProtectedRoute({ requireEmailVerified: true });
}

// Route guard components for declarative usage
interface RouteGuardProps {
  children: React.ReactNode;
  requiredRole?: string | string[];
  requireEmailVerified?: boolean;
  fallback?: React.ReactNode;
}

export function RouteGuard({
  children,
  requiredRole,
  requireEmailVerified = false,
  fallback,
}: RouteGuardProps) {
  const authState = useProtectedRoute({
    requiredRole,
    requireEmailVerified,
  });

  if (authState.isLoading) {
    return fallback || (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-32 w-32 border-b-2 border-gray-900"></div>
      </div>
    );
  }

  if (!authState.isAuthenticated) {
    return fallback || null;
  }

  if (!authState.isAuthorized) {
    return fallback || (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <h1 className="text-4xl font-bold text-gray-900 mb-4">Access Denied</h1>
          <p className="text-gray-600 mb-8">
            You don't have permission to access this page.
          </p>
          <button
            onClick={() => window.history.back()}
            className="bg-blue-600 hover:bg-blue-700 text-white font-bold py-2 px-4 rounded"
          >
            Go Back
          </button>
        </div>
      </div>
    );
  }

  if (requireEmailVerified && !authState.isEmailVerified) {
    return fallback || (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <h1 className="text-4xl font-bold text-gray-900 mb-4">Email Verification Required</h1>
          <p className="text-gray-600 mb-8">
            Please verify your email address to access this page.
          </p>
          <button
            onClick={() => window.location.href = '/verify-email'}
            className="bg-blue-600 hover:bg-blue-700 text-white font-bold py-2 px-4 rounded"
          >
            Verify Email
          </button>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}

// Specific role guards
export function AdminGuard({ children }: { children: React.ReactNode }) {
  return (
    <RouteGuard requiredRole="ADMIN">
      {children}
    </RouteGuard>
  );
}

export function InstructorGuard({ children }: { children: React.ReactNode }) {
  return (
    <RouteGuard requiredRole={['INSTRUCTOR', 'ADMIN']}>
      {children}
    </RouteGuard>
  );
}

export function StudentGuard({ children }: { children: React.ReactNode }) {
  return (
    <RouteGuard requiredRole={['STUDENT', 'INSTRUCTOR', 'ADMIN']}>
      {children}
    </RouteGuard>
  );
}

export function EmailVerifiedGuard({ children }: { children: React.ReactNode }) {
  return (
    <RouteGuard requireEmailVerified>
      {children}
    </RouteGuard>
  );
}