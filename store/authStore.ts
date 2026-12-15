import { create } from "zustand";
import {
  PERMISOS_EDITAR_POR_ZONA,
  type PermisosResueltos,
  type UserInfo,
} from "@/types/auth";

interface AuthState {
  token: string | null;
  user: UserInfo | null;
  isAuthenticated: boolean;
  isLoading: boolean;

  login: (token: string, user: UserInfo) => void;
  logout: () => Promise<void>;
  restoreSession: () => Promise<boolean>;
  getToken: () => string | null;
  hasPermission: (moduloId: number, permisoClave: string) => boolean;
  canAccessModule: (moduloId: number) => boolean;
  updatePermisos: (permisos: PermisosResueltos) => void;
  markPasswordChanged: () => void;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  token: null,
  user: null,
  isAuthenticated: false,
  isLoading: true,

  login: (token: string, user: UserInfo) => {
    set({ token, user, isAuthenticated: true, isLoading: false });
  },

  logout: async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      // El estado local se limpia igualmente.
    }
    set({ token: null, user: null, isAuthenticated: false, isLoading: false });
  },

  restoreSession: async () => {
    if (typeof window === "undefined") {
      set({ isLoading: false });
      return false;
    }
    try {
      const response = await fetch("/api/auth/me", { cache: "no-store" });
      if (!response.ok) {
        set({ token: null, user: null, isAuthenticated: false, isLoading: false });
        return false;
      }
      const data: { ok: boolean; user?: UserInfo } = await response.json();
      if (!data.ok || !data.user) {
        set({ token: null, user: null, isAuthenticated: false, isLoading: false });
        return false;
      }
      set({ token: null, user: data.user, isAuthenticated: true, isLoading: false });
      return true;
    } catch {
      set({ token: null, user: null, isAuthenticated: false, isLoading: false });
      return false;
    }
  },

  getToken: () => get().token,

  hasPermission: (moduloId: number, permisoClave: string) => {
    const { user } = get();
    if (!user) return false;
    if (user.isSuperAdmin) return true;
    return user.permisos[moduloId]?.includes(permisoClave) ?? false;
  },

  canAccessModule: (moduloId: number) => {
    const { user } = get();
    if (!user) return false;
    if (user.isSuperAdmin) return true;
    const permisos = user.permisos[moduloId];
    return permisos
      ? permisos.includes("ver") ||
          PERMISOS_EDITAR_POR_ZONA.some((permission) => permisos.includes(permission))
      : false;
  },

  updatePermisos: (permisos: PermisosResueltos) => {
    const { user } = get();
    if (!user) return;
    set({ user: { ...user, permisos } });
  },

  markPasswordChanged: () => {
    const { user } = get();
    if (!user) return;
    set({ user: { ...user } });
  },
}));
