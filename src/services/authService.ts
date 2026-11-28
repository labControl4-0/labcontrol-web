import { api } from "./apiClient";
import { clearSession, saveSession, type SessionUser } from "./session";

// POST /api/Auth/login answers { id, name, email, token }; register answers the user without a token
interface LoginResponse extends SessionUser {
  token: string;
}

export const login = async (email: string, password: string): Promise<SessionUser> => {
  const { token, id, name, email: userEmail } = await api.post<LoginResponse>(
    "/Auth/login",
    { email, password },
    { auth: false },
  );
  const user = { id, name, email: userEmail };
  saveSession(token, user);
  return user;
};

export const register = (name: string, email: string, password: string) =>
  api.post<SessionUser>("/Auth/register", { name, email, password }, { auth: false });

export const logout = () => clearSession("logout");
