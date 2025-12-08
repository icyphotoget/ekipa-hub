// app/dashboard/page.tsx
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../lib/supabaseClient";


type UserGroup = {
  id: string;
  name: string;
  invite_code: string;
};

const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function generateInviteCode(length = 6) {
  let out = "";
  for (let i = 0; i < length; i++) {
    out += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return out;
}

export default function DashboardPage() {
  const router = useRouter();

  const [userId, setUserId] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);

  const [groups, setGroups] = useState<UserGroup[]>([]);
  const [loadingGroups, setLoadingGroups] = useState(true);

  const [newGroupName, setNewGroupName] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const [joinCode, setJoinCode] = useState("");
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);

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
    };

    loadUser();
  }, [router]);

  // groups
  useEffect(() => {
    if (!userId) return;
    loadGroups();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  async function loadGroups() {
  setLoadingGroups(true);

  const { data, error } = await supabase
    .from("group_members")
    .select("group_id, groups(id, name, invite_code)")
    .eq("user_id", userId);

  if (error) {
    console.error(error);
    setGroups([]);
    setLoadingGroups(false);
    return;
  }

  const parsed: UserGroup[] =
    (data ?? []).map((row: any) => {
      // Supabase ponekad tipizira "groups" kao array
      const g = Array.isArray(row.groups) ? row.groups[0] : row.groups;

      return {
        id: g?.id ?? row.group_id,
        name: g?.name ?? "Neimenovana ekipa",
        invite_code: g?.invite_code ?? "",
      };
    }) ?? [];

  setGroups(parsed);
  setLoadingGroups(false);
}


 async function handleCreateGroup(e: React.FormEvent) {
  e.preventDefault();
  if (!newGroupName.trim() || !userId) return;

  setCreating(true);
  setCreateError(null);

  try {
    const name = newGroupName.trim();

    // 1) generiramo ID i invite kod na klijentu
    const groupId =
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : Math.random().toString(36).slice(2);

    const invite = generateInviteCode(6); // ako već imaš ovu funkciju; inače stavi bilo koji string

    // 2) ubaci grupu – BEZ .select() / .single()
   const { error: groupError } = await supabase.from("groups").insert({
  id: groupId,
  name,
  invite_code: invite,
  created_by: userId, // 🔥 OVO JE KLJUČNO
});


    if (groupError) {
      console.error("group insert error", groupError);
      throw new Error(groupError.message ?? "Greška pri kreiranju ekipe.");
    }

    // 3) dodaj usera kao člana te grupe
    const { error: memberError } = await supabase
      .from("group_members")
      .insert({
        group_id: groupId,
        user_id: userId,
      });

    if (memberError) {
      console.error("member insert error", memberError);
      throw new Error(
        memberError.message ?? "Greška pri dodavanju u ekipu."
      );
    }

    setNewGroupName("");
    await loadGroups(); // refresh liste ekipa
  } catch (err: any) {
    console.error("handleCreateGroup error", err);
    setCreateError(
      err?.message ?? "Nešto je pošlo po zlu pri kreiranju ekipe."
    );
  } finally {
    setCreating(false);
  }
}


  async function handleJoinGroup(e: React.FormEvent) {
    e.preventDefault();
    if (!joinCode.trim() || !userId) return;

    setJoining(true);
    setJoinError(null);

    try {
      const code = joinCode.trim().toUpperCase();

      const { data: group, error: groupError } = await supabase
        .from("groups")
        .select("id, name, invite_code")
        .ilike("invite_code", code)
        .single();

      if (groupError || !group) {
        throw new Error("Nema ekipe s tim kodom.");
      }

      const { error: memberError } = await supabase
        .from("group_members")
        .insert({
          group_id: group.id,
          user_id: userId,
        });

      if (memberError) {
        if ((memberError as any).code === "23505") {
          setJoinError("Već si u toj ekipi.");
        } else {
          console.error(memberError);
          throw new Error(memberError.message);
        }
      } else {
        setJoinCode("");
        await loadGroups();
      }
    } catch (err: any) {
      setJoinError(err.message ?? "Nešto je pošlo po zlu.");
    } finally {
      setJoining(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#050816] text-slate-50 flex justify-center px-3 sm:px-4 py-5">
      <div className="w-full max-w-4xl space-y-6 sm:space-y-8">
        {/* Top bar */}
        <header className="flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] uppercase tracking-[0.3em] text-slate-500">
              dashboard
            </p>
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight">
              Tvoje ekipe
            </h1>
            {userEmail && (
              <p className="text-[12px] text-slate-400 mt-1">
                Ulogiran kao{" "}
                <span className="text-slate-100 font-medium">
                  {userEmail}
                </span>
              </p>
            )}
          </div>

          <button
            onClick={() => router.push("/")}
            className="text-[11px] text-slate-400 hover:text-slate-100 underline underline-offset-4"
          >
            ← Početna
          </button>
        </header>

        {/* Groups list */}
        <section className="rounded-2xl border border-white/10 bg-gradient-to-br from-white/5 to-white/0 p-4 sm:p-5 shadow-[0_18px_60px_rgba(15,23,42,0.75)] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold">Ekipe u kojima si</h2>
              <p className="text-[11px] text-slate-400">
                Tvoje privatne mini BeReal / Geneva grupe.
              </p>
            </div>
            <span className="text-[11px] text-slate-500">
              {loadingGroups ? "Učitavanje…" : `${groups.length} ekipa`}
            </span>
          </div>

          {loadingGroups ? (
            <p className="text-sm text-slate-400 mt-2">
              Učitavanje ekipa…
            </p>
          ) : groups.length === 0 ? (
            <div className="mt-3 rounded-xl border border-dashed border-slate-700 bg-slate-950/80 px-4 py-3 text-sm text-slate-400">
              Još nemaš nijednu ekipu. Napravi novu ili se pridruži kodom
              ispod.
            </div>
          ) : (
            <ul className="mt-2 space-y-2.5">
              {groups.map((g) => (
                <li
                  key={g.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-white/10 bg-slate-950/70 px-3.5 py-2.5 text-sm hover:border-sky-400/70 hover:bg-slate-900/80 transition"
                >
                  <div className="space-y-0.5">
                    <p className="font-medium text-slate-50">
                      {g.name}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      Kod:{" "}
                      <span className="font-mono text-slate-100 bg-slate-800/80 px-2 py-0.5 rounded-lg">
                        {g.invite_code}
                      </span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => router.push(`/group/${g.id}`)}
                    className="self-start sm:self-auto rounded-full bg-sky-500/90 hover:bg-sky-400 px-4 py-1.5 text-[11px] font-semibold text-slate-950 transition"
                  >
                    Otvori grupu
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Create / Join cards */}
        <section className="grid md:grid-cols-2 gap-4 sm:gap-5">
          {/* Create group */}
          <div className="rounded-2xl border border-white/10 bg-slate-900/90 p-4 sm:p-5 space-y-3">
            <h2 className="text-sm font-semibold">Napravi novu ekipu</h2>
            <p className="text-[11px] text-slate-400">
              Za kvart, faks, posao ili random grupu koja stalno visi skupa.
            </p>
            <form
              onSubmit={handleCreateGroup}
              className="space-y-2 text-sm"
            >
              <label className="space-y-1 block">
                <span className="text-[11px] text-slate-300">
                  Ime ekipe
                </span>
                <input
                  type="text"
                  value={newGroupName}
                  onChange={(e) => setNewGroupName(e.target.value)}
                  placeholder="npr. Subota izlazak, Fifa squad…"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </label>
              <button
                type="submit"
                disabled={creating || !newGroupName.trim()}
                className="mt-1 inline-flex items-center justify-center rounded-xl bg-emerald-500/90 hover:bg-emerald-400 px-4 py-2 text-[11px] font-semibold text-slate-950 transition disabled:opacity-60"
              >
                {creating ? "Kreiram…" : "Kreiraj ekipu"}
              </button>
              {createError && (
                <p className="text-[11px] text-red-400 mt-1">
                  {createError}
                </p>
              )}
            </form>
          </div>

          {/* Join group */}
          <div className="rounded-2xl border border-white/10 bg-slate-900/90 p-4 sm:p-5 space-y-3">
            <h2 className="text-sm font-semibold">
              Upadni u ekipu s kodom
            </h2>
            <p className="text-[11px] text-slate-400">
              Netko ti je poslao kod na WhatsAppu? Ubaci ga i odmah si unutra.
            </p>
            <form
              onSubmit={handleJoinGroup}
              className="space-y-2 text-sm"
            >
              <label className="space-y-1 block">
                <span className="text-[11px] text-slate-300">
                  Kod ekipe
                </span>
                <input
                  type="text"
                  value={joinCode}
                  onChange={(e) =>
                    setJoinCode(e.target.value.toUpperCase())
                  }
                  placeholder="NPR. 7GJXK2"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500 tracking-[0.3em] uppercase"
                />
              </label>
              <button
                type="submit"
                disabled={joining || !joinCode.trim()}
                className="mt-1 inline-flex items-center justify-center rounded-xl bg-sky-500/90 hover:bg-sky-400 px-4 py-2 text-[11px] font-semibold text-slate-950 transition disabled:opacity-60"
              >
                {joining ? "Provjeravam…" : "Pridruži se ekipi"}
              </button>
              {joinError && (
                <p className="text-[11px] text-red-400 mt-1">
                  {joinError}
                </p>
              )}
            </form>
          </div>
        </section>
      </div>
    </main>
  );
}
