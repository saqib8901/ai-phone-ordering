import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { auth, User } from '@/lib/api';

interface AuthContextType {
  user: User | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  signIn: (email: string, password: string) => Promise<{ error: Error | null }>;
  signUp: (data: {
    email: string;
    password: string;
    fullName: string;
    businessName: string;
    phoneNumber: string;
    businessType?: string;
  }) => Promise<{ error: Error | null; user?: User }>;
  signOut: () => void;
  logout: () => void;
  login: (email: string, password: string) => Promise<void>;
  refreshUserData: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const loadUserFromStorage = () => {
    const token = localStorage.getItem('auth_token');
    const storedUser = localStorage.getItem('user');
    
    if (token && storedUser) {
      try {
        setUser(JSON.parse(storedUser));
      } catch {
        localStorage.removeItem('auth_token');
        localStorage.removeItem('user');
      }
    }
    setIsLoading(false);
  };

  const refreshUserData = async () => {
    try {
      const userData = await auth.verify();
      setUser(userData);
      localStorage.setItem('user', JSON.stringify(userData));
    } catch {
      // Token invalid, clear storage
      localStorage.removeItem('auth_token');
      localStorage.removeItem('user');
      setUser(null);
    }
  };

  useEffect(() => {
    loadUserFromStorage();
    
    // Verify token is still valid
    const token = localStorage.getItem('auth_token');
    if (token) {
      refreshUserData().catch(() => {
        // Silent fail - user will be logged out
      });
    }
  }, []);

  const signIn = async (email: string, password: string) => {
    try {
      const { user: userData } = await auth.login(email, password);
      setUser(userData);
      return { error: null };
    } catch (error) {
      return { error: error instanceof Error ? error : new Error('Login failed') };
    }
  };

  const signUp = async (data: {
    email: string;
    password: string;
    fullName: string;
    businessName: string;
    phoneNumber: string;
    businessType?: string;
  }) => {
    try {
      const { user: userData } = await auth.signup(data);
      setUser(userData);
      return { error: null, user: userData };
    } catch (error) {
      return { error: error instanceof Error ? error : new Error('Signup failed') };
    }
  };

  const signOut = () => {
    auth.logout();
    setUser(null);
  };

  const login = async (email: string, password: string) => {
    const { error } = await signIn(email, password);
    if (error) throw error;
  };

  return (
    <AuthContext.Provider value={{ 
      user, 
      isLoading, 
      isAuthenticated: !!user,
      signIn,
      signUp,
      signOut,
      logout: signOut,
      login,
      refreshUserData,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
