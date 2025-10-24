import { useState, useEffect, useCallback } from 'react';

export interface User {
  id: string;
  name: string;
  email: string;
  role: 'ADMIN' | 'INSTRUCTOR' | 'STUDENT';
  isActive: boolean;
  emailVerified: boolean;
  avatar?: string;
  preferences?: Record<string, any>;
  createdAt: string;
  updatedAt: string;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

export interface LoginResponse {
  user: User;
  tokens: AuthTokens;
  rememberMe?: boolean;
}

export interface RegisterResponse {
  user: User;
  tokens: AuthTokens;
}

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api';

class AuthError extends Error {
  constructor(
    message: string,
    public code?: string,
    public statusCode?: number,
    public details?: any
  ) {
    super(message);
    this.name = 'AuthError';
  }
}

class AuthClient {
  private tokens: AuthTokens | null = null;
  private user: User | null = null;
  private refreshPromise: Promise<string> | null = null;

  constructor() {
    this.loadTokensFromStorage();
  }

  // Token management
  private loadTokensFromStorage(): void {
    if (typeof window === 'undefined') return;

    try {
      const storedTokens = localStorage.getItem('auth_tokens');
      if (storedTokens) {
        this.tokens = JSON.parse(storedTokens);
      }

      const storedUser = localStorage.getItem('auth_user');
      if (storedUser) {
        this.user = JSON.parse(storedUser);
      }
    } catch (error) {
      console.error('Error loading auth data:', error);
      this.clearTokens();
    }
  }

  private saveTokensToStorage(tokens: AuthTokens, rememberMe: boolean = false): void {
    if (typeof window === 'undefined') return;

    try {
      const storage = rememberMe ? localStorage : sessionStorage;
      storage.setItem('auth_tokens', JSON.stringify(tokens));

      if (rememberMe) {
        localStorage.setItem('auth_remember', 'true');
      } else {
        localStorage.removeItem('auth_remember');
      }
    } catch (error) {
      console.error('Error saving tokens:', error);
    }
  }

  private saveUserToStorage(user: User): void {
    if (typeof window === 'undefined') return;

    try {
      localStorage.setItem('auth_user', JSON.stringify(user));
    } catch (error) {
      console.error('Error saving user:', error);
    }
  }

  private clearTokens(): void {
    if (typeof window === 'undefined') return;

    localStorage.removeItem('auth_tokens');
    localStorage.removeItem('auth_user');
    localStorage.removeItem('auth_remember');
    sessionStorage.removeItem('auth_tokens');
    this.tokens = null;
    this.user = null;
  }

  // Token validation
  private isTokenExpired(token: string): boolean {
    try {
      const payload = JSON.parse(atob(token.split('.')[1]));
      const currentTime = Math.floor(Date.now() / 1000);
      return payload.exp < currentTime;
    } catch (error) {
      return true;
    }
  }

  private isTokenExpiringSoon(token: string, bufferMinutes: number = 5): boolean {
    try {
      const payload = JSON.parse(atob(token.split('.')[1]));
      const currentTime = Math.floor(Date.now() / 1000);
      const expirationTime = payload.exp - (bufferMinutes * 60);
      return currentTime >= expirationTime;
    } catch (error) {
      return true;
    }
  }

  // HTTP helpers
  private async makeRequest<T>(
    endpoint: string,
    options: RequestInit = {}
  ): Promise<T> {
    const url = `${API_BASE_URL}${endpoint}`;

    const defaultHeaders: Record<string, string> = {
      'Content-Type': 'application/json',
    };

    if (this.tokens?.accessToken) {
      defaultHeaders.Authorization = `Bearer ${this.tokens.accessToken}`;
    }

    const response = await fetch(url, {
      ...options,
      headers: {
        ...defaultHeaders,
        ...options.headers,
      },
    });

    const data = await response.json();

    if (!response.ok) {
      throw new AuthError(
        data.error || 'Request failed',
        data.code,
        response.status,
        data.details
      );
    }

    return data;
  }

  // Token refresh
  private async refreshAccessToken(): Promise<string> {
    if (!this.tokens?.refreshToken) {
      throw new AuthError('No refresh token available', 'NO_REFRESH_TOKEN');
    }

    // If a refresh is already in progress, return the existing promise
    if (this.refreshPromise) {
      return this.refreshPromise;
    }

    this.refreshPromise = this.performTokenRefresh();

    try {
      const newAccessToken = await this.refreshPromise;
      return newAccessToken;
    } finally {
      this.refreshPromise = null;
    }
  }

  private async performTokenRefresh(): Promise<string> {
    try {
      const response = await this.makeRequest<{ accessToken: string; user: User }>(
        '/auth/refresh-token',
        {
          method: 'POST',
          body: JSON.stringify({
            refreshToken: this.tokens!.refreshToken,
          }),
        }
      );

      this.tokens!.accessToken = response.accessToken;
      this.user = response.user;
      this.saveTokensToStorage(this.tokens!, localStorage.getItem('auth_remember') === 'true');
      this.saveUserToStorage(response.user);

      return response.accessToken;
    } catch (error) {
      // If refresh fails, clear tokens and redirect to login
      this.clearTokens();
      throw error;
    }
  }

  // Authentication methods
  async login(email: string, password: string, rememberMe: boolean = false): Promise<LoginResponse> {
    const response = await this.makeRequest<LoginResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password, rememberMe }),
    });

    this.tokens = response.tokens;
    this.user = response.user;
    this.saveTokensToStorage(response.tokens, rememberMe);
    this.saveUserToStorage(response.user);

    return response;
  }

  async register(userData: {
    name: string;
    email: string;
    password: string;
    confirmPassword: string;
  }): Promise<RegisterResponse> {
    const response = await this.makeRequest<RegisterResponse>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(userData),
    });

    this.tokens = response.tokens;
    this.user = response.user;
    this.saveTokensToStorage(response.tokens);
    this.saveUserToStorage(response.user);

    return response;
  }

  async logout(): Promise<void> {
    if (this.tokens) {
      try {
        await this.makeRequest<void>('/auth/logout', {
          method: 'POST',
          body: JSON.stringify({
            refreshToken: this.tokens.refreshToken,
          }),
        });
      } catch (error) {
        console.error('Error during logout:', error);
      }
    }

    this.clearTokens();
  }

  async requestPasswordReset(email: string): Promise<void> {
    await this.makeRequest<void>('/auth/request-password-reset', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  }

  async resetPassword(token: string, password: string, confirmPassword: string): Promise<void> {
    await this.makeRequest<void>('/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ token, password, confirmPassword }),
    });
  }

  async verifyEmail(token: string): Promise<void> {
    await this.makeRequest<void>(`/auth/verify-email?token=${token}`);
  }

  async resendVerificationEmail(email: string): Promise<void> {
    await this.makeRequest<void>('/auth/resend-verification', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  }

  async changePassword(currentPassword: string, newPassword: string, confirmPassword: string): Promise<void> {
    await this.makeRequest<void>('/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword, confirmPassword }),
    });
  }

  // Getters
  isAuthenticated(): boolean {
    return !!(this.tokens?.accessToken && this.user);
  }

  isTokenValid(): boolean {
    if (!this.tokens?.accessToken) return false;
    return !this.isTokenExpired(this.tokens.accessToken);
  }

  shouldRefreshToken(): boolean {
    if (!this.tokens?.accessToken) return false;
    return this.isTokenExpiringSoon(this.tokens.accessToken);
  }

  getCurrentUser(): User | null {
    return this.user;
  }

  getAccessToken(): string | null {
    return this.tokens?.accessToken || null;
  }

  getUserRole(): string | null {
    return this.user?.role || null;
  }

  hasRole(role: string | string[]): boolean {
    if (!this.user) return false;
    const roles = Array.isArray(role) ? role : [role];
    return roles.includes(this.user.role);
  }

  isAdmin(): boolean {
    return this.hasRole('ADMIN');
  }

  isInstructor(): boolean {
    return this.hasRole('INSTRUCTOR');
  }

  isStudent(): boolean {
    return this.hasRole('STUDENT');
  }

  // Request wrapper with automatic token refresh
  async authenticatedRequest<T>(
    endpoint: string,
    options: RequestInit = {}
  ): Promise<T> {
    if (!this.tokens?.accessToken) {
      throw new AuthError('Not authenticated', 'NOT_AUTHENTICATED', 401);
    }

    // Check if token is expired or expiring soon
    if (this.isTokenExpired(this.tokens.accessToken) || this.isTokenExpiringSoon(this.tokens.accessToken)) {
      try {
        await this.refreshAccessToken();
      } catch (error) {
        throw new AuthError('Session expired', 'SESSION_EXPIRED', 401);
      }
    }

    return this.makeRequest<T>(endpoint, options);
  }
}

// Singleton instance
const authClient = new AuthClient();

// React hooks
export function useAuth() {
  const [user, setUser] = useState<User | null>(authClient.getCurrentUser());
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(authClient.isAuthenticated());
  const [isLoading, setIsLoading] = useState<boolean>(true);

  useEffect(() => {
    const checkAuth = () => {
      const currentUser = authClient.getCurrentUser();
      const isAuth = authClient.isAuthenticated();
      const isTokenValid = authClient.isTokenValid();

      setUser(currentUser);
      setIsAuthenticated(isAuth && isTokenValid);
      setIsLoading(false);
    };

    checkAuth();

    // Listen for storage changes (for multi-tab support)
    const handleStorageChange = (event: StorageEvent) => {
      if (event.key === 'auth_tokens' || event.key === 'auth_user') {
        checkAuth();
      }
    };

    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, []);

  const login = useCallback(async (email: string, password: string, rememberMe?: boolean) => {
    setIsLoading(true);
    try {
      const response = await authClient.login(email, password, rememberMe);
      setUser(response.user);
      setIsAuthenticated(true);
      return response;
    } finally {
      setIsLoading(false);
    }
  }, []);

  const register = useCallback(async (userData: {
    name: string;
    email: string;
    password: string;
    confirmPassword: string;
  }) => {
    setIsLoading(true);
    try {
      const response = await authClient.register(userData);
      setUser(response.user);
      setIsAuthenticated(true);
      return response;
    } finally {
      setIsLoading(false);
    }
  }, []);

  const logout = useCallback(async () => {
    setIsLoading(true);
    try {
      await authClient.logout();
      setUser(null);
      setIsAuthenticated(false);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const updateUser = useCallback((updatedUser: User) => {
    setUser(updatedUser);
    authClient.user = updatedUser;
    authClient.saveUserToStorage(updatedUser);
  }, []);

  return {
    user,
    isAuthenticated,
    isLoading,
    login,
    register,
    logout,
    updateUser,
    // Expose auth client methods
    requestPasswordReset: authClient.requestPasswordReset.bind(authClient),
    resetPassword: authClient.resetPassword.bind(authClient),
    verifyEmail: authClient.verifyEmail.bind(authClient),
    resendVerificationEmail: authClient.resendVerificationEmail.bind(authClient),
    changePassword: authClient.changePassword.bind(authClient),
    authenticatedRequest: authClient.authenticatedRequest.bind(authClient),
    // Role helpers
    hasRole: authClient.hasRole.bind(authClient),
    isAdmin: authClient.isAdmin.bind(authClient),
    isInstructor: authClient.isInstructor.bind(authClient),
    isStudent: authClient.isStudent.bind(authClient),
  };
}

export function useAuthenticatedRequest() {
  const { isAuthenticated, logout } = useAuth();

  return useCallback(async <T>(
    endpoint: string,
    options: RequestInit = {}
  ): Promise<T> => {
    if (!isAuthenticated) {
      throw new AuthError('Not authenticated', 'NOT_AUTHENTICATED', 401);
    }

    try {
      return await authClient.authenticatedRequest<T>(endpoint, options);
    } catch (error) {
      if (error instanceof AuthError && error.code === 'SESSION_EXPIRED') {
        await logout();
      }
      throw error;
    }
  }, [isAuthenticated, logout]);
}

export { authClient, AuthError };
export type { User, AuthTokens, LoginResponse, RegisterResponse };