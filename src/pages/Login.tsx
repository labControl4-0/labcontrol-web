import React, { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Clock, Loader2 } from "lucide-react";
import FormError from "@/components/auth/FormError";
import PasswordInput from "@/components/auth/PasswordInput";
import { authInputClassName } from "@/components/auth/authStyles";
import { afterSignInPath, type AuthRedirectState } from "@/components/auth/authRedirect";
import { ApiError } from "@/services/apiError";
import { login } from "@/services/authService";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();
  const location = useLocation();
  const sessionExpired = (location.state as AuthRedirectState | null)?.reason === "expired";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (loading) return;
    setLoading(true);
    setError(null);

    try {
      await login(email, password);
      toast.success("Login successful!");
      navigate(afterSignInPath(location.state), { replace: true });
    } catch (error) {
      // 400/401 are wrong or missing credentials; anything else (network, timeout, server) says why
      const credentialsRejected = !(error instanceof ApiError) || error.status === 400 || error.status === 401;
      setError(credentialsRejected ? "Invalid email or password. Check your details and try again." : error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <header className="flex flex-col gap-1.5">
        <h1 className="text-[28px] font-bold tracking-tight">Sign in</h1>
        <p className="text-sm text-gray-400">Use the email registered with your company.</p>
      </header>

      {sessionExpired && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-[10px] border border-blue-400/30 bg-blue-500/10 px-3.5 py-3 text-[13px] leading-snug text-blue-100"
        >
          <Clock className="mt-px h-[18px] w-[18px] shrink-0 text-blue-300" aria-hidden="true" />
          <span>Your session has expired. Please sign in again.</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex flex-col gap-[18px] [@media(max-height:640px)]:gap-3.5">
        <div className="flex flex-col gap-2">
          <label htmlFor="email" className="text-[13px] font-medium text-gray-300">
            Email
          </label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            required
            placeholder="name@company.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "login-error" : undefined}
            className={authInputClassName}
          />
        </div>

        <div className="flex flex-col gap-2">
          <div className="flex items-baseline justify-between">
            <label htmlFor="password" className="text-[13px] font-medium text-gray-300">
              Password
            </label>
            <a href="#" className="text-[13px] text-blue-400 hover:text-blue-300 hover:underline">
              Forgot password?
            </a>
          </div>
          <PasswordInput
            id="password"
            name="password"
            autoComplete="current-password"
            required
            placeholder="Your password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "login-error" : undefined}
            className={authInputClassName}
          />
        </div>

        {error && <FormError id="login-error" message={error} />}

        <button
          type="submit"
          disabled={loading}
          aria-busy={loading}
          className="mt-1.5 flex h-12 items-center justify-center gap-2 rounded-[10px] bg-blue-600 text-[15px] font-semibold text-white transition hover:bg-blue-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#111827] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          {loading ? "Signing in..." : "Sign in"}
        </button>
      </form>

      <p className="text-sm text-gray-400">
        Don’t have an account?{" "}
        <Link to="/register" className="text-blue-400 hover:text-blue-300 hover:underline">
          Create one
        </Link>
      </p>
    </>
  );
}
