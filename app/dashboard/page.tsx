// app/dashboard/page.tsx
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { supabase } from "../../lib/supabaseClient";

type Group = {
  id: string;
  name: string;
  invite_code: string;
};

export default function DashboardPage() {
  const router = useRouter();

  const [loadingUser, setLoadingUser] = useState(true);
  const [userId, setUserId] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);

  const [groups, setGroups] = useState<Group[]>([]);
  const [groupsLoading, setGroupsLoading] = useState(false);

  const [newGroupName, setNewGroupName] = useState("");
  const [createError, setCreateError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const [joinCode, setJoinCode] = useState("");
  const [joinError, setJoinError] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);

  // user
  useEffect(() => {
    const loadUser = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        router.push("/");
        return;
      }

      setUserId(user.id);
      setUserEmail(user.email ?? null);
      setLoadingUser(false);
    };

    loadUser();
  }, [router]);

  // grupe
  useEffect(() => {
    if (!userId) return;

    const fetchGroups = async () => {
      setGroupsLoading(true);
      const { data, error } = await supabase
        .from("group_members")
        .select("group_id, groups(id, name, invite_code)")
        .eq("user_id", userId);

      if (error) {
        console.error(error);
        setGroups([]);
      } else {
        const mapped: Group[] =
          data
            ?.map((row: any) => row.groups)
            .filter(Boolean) ?? [];
        setGroups(mapped);
      }

      setGroupsLoading(false);
    };

    fetchGroups();
  }, [userId]);

  const generateInviteCode = () => {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let code = "";
    for (let i = 0; i < 6; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return code;
  };

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId) return;

    setCreating(true);
    setCreateError(null);

    try {
      if (!newGroupName.trim()) {
        throw new Error("Ime ekipe ne može biti prazno.");
      }

      const inviteCode = generateInviteCode();

      const { data: group, error: groupError } = await supabase
        .from("groups")
        .insert({
          name: newGroupName.trim(),
          invite_code: inviteCode,
          created_by: userId,
        })
        .select("*")
        .single();

      if (groupError || !group) {
        console.error(groupError);
        throw new Error(groupError?.message ?? "Neuspjelo kreiranje ekipe.");
      }

      const { error: memberError } = await supabase
        .from("group_members")
        .insert({
          group_id: group.id,
          user_id: userId,
          role: "owner",
        });

      if (memberError) {
        console.error(memberError);
        throw new Error(memberError.message ?? "Neuspjelo dodavanje u ekipu.");
      }

      setGroups((prev) => [...prev, group as Group]);
      setNewGroupName("");
    } catch (err: any) {
      setCreateError(err.message ?? "Nešto je pošlo po zlu.");
    } finally {
      setCreating(false);
    }
  };

  const handleJoinGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId) return;

    setJoining(true);
    setJoinError(null);

    try {
      const code = joinCode.trim().toUpperCase();
      if (!code) throw new Error("Upiši kod ekipe.");

      const { data: group, error: groupError } = await supabase
        .from("groups")
        .select("id, name, invite_code")
        .ilike("invite_code", code)
        .single();

      if (groupError || !group) {
        throw new Error("Ekipa s tim kodom ne postoji.");
      }

      const { error: memberError } = await supabase
        .from("group_members")
        .insert({
          group_id: group.id,
          user_id: userId,
          role: "member",
        });

      if (memberError) {
        if ((memberError as any).code === "23505") {
          throw new Error("Već si u toj ekipi.");
        }
        throw new Error(memberError.message ?? "Neuspjelo pridruživanje ekipi.");
      }

      setGroups((prev) => {
        const exists = prev.some((g) => g.id === group.id);
        if (exists) return prev;
        return [...prev, group as Group];
      });

      setJoinCode("");
    } catch (err: any) {
      setJoinError(err.message ?? "Nešto je pošlo po zlu.");
    } finally {
      setJoining(false);
    }
  };

  if (loadingUser) {
    return (
      <main className="min-h-screen flex items-center justify-center">
        <p className="text-sm text-slate-400">Učitavanje...</p>
      </main>
    );
  }

  return (
    <main className="min-h-screen px-4 py-6 flex justify-center">
      <div className="w-full max-w-3xl space-y-8">
        <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-slate-400">
              dashboard
            </p>
            <h1 className="text-2xl font-semibold tracking-tight">
              Tvoje ekipe
            </h1>
            <p className="text-xs text-slate-400 mt-1">
              Ulogiran kao{" "}
              <span className="font-medium text-slate-200">
                {userEmail ?? "nepoznato"}
              </span>
            </p>
          </div>
          <button
            onClick={() => router.push("/")}
            className="text-xs text-slate-400 hover:text-slate-200 underline underline-offset-4"
          >
            ← Natrag na početnu
          </button>
        </header>

        {/* Liste ekipa */}
        <section className="border border-slate-800 bg-slate-900/60 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-100">
              Ekipe u kojima si
            </h2>
          </div>

          {groupsLoading ? (
            <p className="text-sm text-slate-400">Učitavanje ekipa...</p>
          ) : groups.length === 0 ? (
            <p className="text-sm text-slate-400">
              Još nemaš nijednu ekipu. Kreiraj novu ili se pridruži preko koda.
            </p>
          ) : (
            <ul className="space-y-2">
              {groups.map((group) => (
                <li key={group.id}>
                  <Link
                    href={`/group/${group.id}`}
                    className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/40 px-3 py-2 text-sm hover:border-sky-500 hover:bg-slate-900 transition"
                  >
                    <div>
                      <p className="font-medium text-slate-100">
                        {group.name}
                      </p>
                      <p className="text-xs text-slate-500">
                        Kod ekipe:{" "}
                        <span className="font-mono text-slate-300">
                          {group.invite_code}
                        </span>
                      </p>
                    </div>
                    <span className="text-xs text-sky-400">
                      Otvori grupu →
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Kreiranje ekipe */}
        <section className="border border-slate-800 bg-slate-900/60 rounded-2xl p-5 space-y-4">
          <h2 className="text-sm font-semibold text-slate-100">
            Napravi novu ekipu
          </h2>
          <form onSubmit={handleCreateGroup} className="space-y-3 text-sm">
            <div className="space-y-1">
              <label htmlFor="group-name" className="text-slate-200">
                Ime ekipe
              </label>
              <input
                id="group-name"
                type="text"
                value={newGroupName}
                onChange={(e) => setNewGroupName(e.target.value)}
                placeholder="npr. Kvart subota, FER ekipa, Fifa squad..."
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-slate-50 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>
            {createError && (
              <p className="text-xs text-red-400">{createError}</p>
            )}
            <button
              type="submit"
              disabled={creating}
              className="inline-flex items-center justify-center rounded-xl border border-sky-500 bg-sky-500/10 px-4 py-2 text-xs font-medium text-sky-100 hover:bg-sky-500/20 transition disabled:opacity-60"
            >
              {creating ? "Kreiram..." : "Kreiraj ekipu"}
            </button>
          </form>
        </section>

        {/* Join preko koda */}
        <section className="border border-slate-800 bg-slate-900/60 rounded-2xl p-5 space-y-4">
          <h2 className="text-sm font-semibold text-slate-100">
            Pridruži se ekipi s kodom
          </h2>
          <form onSubmit={handleJoinGroup} className="space-y-3 text-sm">
            <div className="space-y-1">
              <label htmlFor="join-code" className="text-slate-200">
                Kod ekipe
              </label>
              <input
                id="join-code"
                type="text"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value)}
                placeholder="npr. 7GJXK2"
                className="w-full uppercase rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-slate-50 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>
            {joinError && (
              <p className="text-xs text-red-400">{joinError}</p>
            )}
            <button
              type="submit"
              disabled={joining}
              className="inline-flex items-center justify-center rounded-xl border border-emerald-500 bg-emerald-500/10 px-4 py-2 text-xs font-medium text-emerald-100 hover:bg-emerald-500/20 transition disabled:opacity-60"
            >
              {joining ? "Pridružujem..." : "Pridruži se ekipi"}
            </button>
          </form>
        </section>
      </div>
    </main>
  );
}
