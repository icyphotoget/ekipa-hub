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
    <main className="min-h-screen flex items-center justify-center px-4">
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

        <section className="border border-slate-800 bg-slate-900/60 rounded-2xl p-6 space-y-6">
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
                Na dashboardu ćemo dodati: kreiranje ekipe, join preko koda i
                kasnije feed & meme board.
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
          Faza 2: auth radi, idemo na ekipe. ✅
        </footer>
      </div>
    </main>
  );
}
