// app/page.tsx
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../lib/supabaseClient";

type AuthView = "sign_in" | "sign_up";

export default function HomePage() {
  const router = useRouter();

  const [authView, setAuthView] = useState<AuthView>("sign_in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);

  // Na mountu provjeravamo usera
  useEffect(() => {
    const getUser = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (user?.email) {
        setUserEmail(user.email);
      } else {
        setUserEmail(null);
      }
    };

    getUser();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user?.email) {
        setUserEmail(session.user.email);
      } else {
        setUserEmail(null);
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setAuthError(null);

    try {
      if (authView === "sign_up") {
        const { error } = await supabase.auth.signUp({
          email,
          password,
        });
        if (error) throw error;
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (error) throw error;
      }
    } catch (err: any) {
      setAuthError(err.message ?? "Nešto je pošlo po zlu.");
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setAuthError(null);

    try {
      const origin =
        typeof window !== "undefined"
          ? window.location.origin
          : process.env.NEXT_PUBLIC_SITE_URL;

      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${origin}/dashboard`,
        },
      });

      if (error) {
        console.error("Google login error", error);
        setAuthError(error.message ?? "Greška pri Google prijavi.");
      }
    } catch (err: any) {
      console.error("Google login exception", err);
      setAuthError(err.message ?? "Nešto je pošlo po zlu s Google loginom.");
    }
  };

  const handleSignOut = async () => {
    setLoading(true);
    try {
      await supabase.auth.signOut();
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const isLoggedIn = !!userEmail;

  return (
    <main className="min-h-screen flex items-center justify-center px-4 bg-[#020617] text-slate-50">
      <div className="w-full max-w-md space-y-8">
        <header className="space-y-2 text-center">
          <p className="text-xs uppercase tracking-[0.2em] text-slate-400">
            ekipa hub
          </p>
          <h1 className="text-3xl font-semibold tracking-tight">
            Digitalni dnevni boravak
          </h1>
          <p className="text-sm text-slate-300">
            Privatni hub za tvoju ekipu. Ulogiraj se, a onda na dashboardu
            radiš i dijeliš ekipe, trenutke i inside fore. 😉
          </p>
        </header>

        <section className="border border-slate-800 bg-slate-900/60 rounded-2xl p-6 space-y-6 shadow-[0_20px_60px_rgba(15,23,42,0.9)]">
          {isLoggedIn ? (
            <div className="space-y-4">
              <div className="space-y-1">
                <p className="text-xs text-slate-400">Ulogiran si kao:</p>
                <p className="text-sm font-medium text-slate-50">
                  {userEmail}
                </p>
              </div>

              <div className="flex flex-col gap-2">
                <button
                  onClick={() => router.push("/dashboard")}
                  className="w-full inline-flex items-center justify-center rounded-xl border border-sky-500 bg-sky-500/10 px-3 py-2 text-sm font-medium text-sky-100 hover:bg-sky-500/20 transition"
                >
                  Idi na dashboard 👥
                </button>

                <button
                  onClick={handleSignOut}
                  disabled={loading}
                  className="w-full inline-flex items-center justify-center rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-sm font-medium text-slate-50 hover:bg-slate-700 transition disabled:opacity-60"
                >
                  {loading ? "Odjavljivanje..." : "Odjavi se"}
                </button>
              </div>

              <p className="text-xs text-slate-400">
                Na dashboardu ćeš naći ekipe, kodove za join i glavni feed
                trenutaka.
              </p>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-center gap-2 text-xs">
                <button
                  onClick={() => setAuthView("sign_in")}
                  className={`px-3 py-1 rounded-full border ${
                    authView === "sign_in"
                      ? "border-sky-500 bg-sky-500/10 text-sky-300"
                      : "border-transparent text-slate-400 hover:text-slate-200"
                  }`}
                >
                  Prijava
                </button>
                <button
                  onClick={() => setAuthView("sign_up")}
                  className={`px-3 py-1 rounded-full border ${
                    authView === "sign_up"
                      ? "border-sky-500 bg-sky-500/10 text-sky-300"
                      : "border-transparent text-slate-400 hover:text-slate-200"
                  }`}
                >
                  Registracija
                </button>
              </div>

              {/* GOOGLE LOGIN */}
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={handleGoogleLogin}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-white text-slate-900 px-3 py-2 text-sm font-medium hover:bg-slate-100 transition"
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 48 48"
                    className="h-4 w-4"
                  >
                    <path
                      fill="#FFC107"
                      d="M43.6 20.5H42V20H24v8h11.3C33.6 31.9 29.3 35 24 35c-7.2 0-13-5.8-13-13s5.8-13 13-13c3.1 0 5.9 1.1 8.1 2.9l5.7-5.7C34.6 3.1 29.6 1 24 1 11.8 1 2 10.8 2 23s9.8 22 22 22c11 0 21-8 21-22 0-1.5-.2-3-.4-4.5z"
                    />
                    <path
                      fill="#FF3D00"
                      d="M6.3 14.7l6.6 4.8C14.4 15.6 18.8 13 24 13c3.1 0 5.9 1.1 8.1 2.9l5.7-5.7C34.6 3.1 29.6 1 24 1 16.1 1 9.2 5.5 6.3 11.9 5.3 13.7 4.7 15.7 4.4 17.8l1.9 1.4z"
                    />
                    <path
                      fill="#4CAF50"
                      d="M24 45c5.2 0 10-1.9 13.7-5.1l-6.3-5.2C29.4 36.5 26.8 37 24 37c-5.2 0-9.6-3.1-11.6-7.5l-6.5 5c3 6.3 9.6 10.5 17.1 10.5z"
                    />
                    <path
                      fill="#1976D2"
                      d="M43.6 20.5H42V20H24v8h11.3C34.9 31.5 30 35 24 35c-3.1 0-5.9-1.1-8.1-2.9l-5.7 5.7C13.4 41.9 18.4 44 24 44c11 0 21-8 21-22 0-1.5-.2-3-.4-4.5z"
                    />
                  </svg>
                  Nastavi s Googleom
                </button>

                <div className="flex items-center gap-2 text-[11px] text-slate-400">
                  <div className="h-px flex-1 bg-slate-700" />
                  <span>ili email</span>
                  <div className="h-px flex-1 bg-slate-700" />
                </div>
              </div>

              {/* EMAIL / LOZINKA FORM */}
              <form onSubmit={handleAuth} className="space-y-4">
                <div className="space-y-2 text-sm">
                  <label className="block text-slate-200" htmlFor="email">
                    Email
                  </label>
                  <input
                    id="email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-50 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500"
                    placeholder="ti@primjer.com"
                  />
                </div>

                <div className="space-y-2 text-sm">
                  <label className="block text-slate-200" htmlFor="password">
                    Lozinka
                  </label>
                  <input
                    id="password"
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-50 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500"
                    placeholder="Minimalno 6 znakova"
                  />
                </div>

                {authError && (
                  <p className="text-xs text-red-400 whitespace-pre-line">
                    {authError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full inline-flex items-center justify-center rounded-xl border border-sky-500 bg-sky-500/10 px-3 py-2 text-sm font-medium text-sky-100 hover:bg-sky-500/20 transition disabled:opacity-60"
                >
                  {loading
                    ? authView === "sign_up"
                      ? "Registracija..."
                      : "Prijava..."
                    : authView === "sign_up"
                    ? "Registriraj se"
                    : "Prijavi se"}
                </button>
              </form>
            </>
          )}
        </section>

        <footer className="text-xs text-center text-slate-500">
          A ŠTA ŠTA JE?
        </footer>
      </div>
    </main>
  );
}
