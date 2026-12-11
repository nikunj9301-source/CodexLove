import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import api from "../services/api.js";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const initializationStarted = useRef(false);

  // Fetch the current authenticated user
  const fetchCurrentUser = async () => {
    try {
      const response = await api("/users/current-user");
      setUser(response.data);
      return response.data;
    } catch (error) {
      setUser(null);
      throw error;
    }
  };

  // Check existing session when application starts
useEffect(() => {
  if (initializationStarted.current) return;

  initializationStarted.current = true;

  const initializeAuth = async () => {
    try {
      await fetchCurrentUser();
    } catch {
      try {
       await api("/users/refresh-token", {
       method: "POST",
       });
        await fetchCurrentUser();
      } catch {
        setUser(null);
      }
    } finally {
      setLoading(false);
    }
  };

  initializeAuth();
}, []);

  // Login
  const login = async (credentials) => {
    const response = await api("/users/login", {
      method: "POST",
      body: JSON.stringify(credentials),
    });

    setUser(response.data);
    return response;
  };

  // Register
  const register = async (userData) => {
    return await api("/users/register", {
      method: "POST",
      body: JSON.stringify(userData),
    });
  };

  // Logout
  const logout = async () => {
    try {
      await api("/users/logout", {
        method: "POST",
      });
    } finally {
      setUser(null);
    }
  };

  const isAuthenticated = Boolean(user);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isAuthenticated,
        login,
        register,
        logout,
        fetchCurrentUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error(
      "useAuth must be used inside AuthProvider"
    );
  }

  return context;
}
