// app/group/[id]/page.tsx
"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { supabase } from "../../../lib/supabaseClient";

type PostWithMeta = {
  id: string;
  content: string;
  status: string;
  created_at: string;
  approvalsCount: number;
  userHasVoted: boolean;
};

type ChatMessage = {
  id: string;
  content: string;
  sender_id: string;
  created_at: string;
};

type Persona =
  | "normal"
  | "drunk"
  | "drama"
  | "clown"
  | "boomerCaps"
  | "toxicGamer"
  | "stoner"
  | "influencer"
  | "edgyTeen"
  | "sigmaGrinder";

async function transformWithAI(text: string, persona: Persona): Promise<string> {
  if (persona === "normal") return text;

  const res = await fetch("/api/persona", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ text, persona }),
  });

  if (!res.ok) {
    console.error("AI error", await res.text());
    return text;
  }

  const data = (await res.json()) as { text?: string };
  return data.text && data.text.trim().length > 0 ? data.text : text;
}

export default function GroupPage() {
  const params = useParams();
  const router = useRouter();
  const groupId = params.id as string;

  const [userId, setUserId] = useState<string | null>(null);
  const [groupName, setGroupName] = useState<string | null>(null);
  const [inviteCode, setInviteCode] = useState<string | null>(null);
  const [memberCount, setMemberCount] = useState<number>(0);

  const [posts, setPosts] = useState<PostWithMeta[]>([]);
  const [loading, setLoading] = useState(true);

  const [newPost, setNewPost] = useState("");
  const [sendError, setSendError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  // 🔹 personality za trenutke
  const [momentPersona, setMomentPersona] = useState<Persona>("normal");

  // chat
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [sendingChat, setSendingChat] = useState(false);

  // 🔹 personality za chat poruke
  const [chatPersona, setChatPersona] = useState<Persona>("normal");

  // USER
useEffect(() => {
  let isMounted = true;

  const loadUser = async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!isMounted) return;

    if (!user) {
      router.push("/");
      return;
    }

    setUserId(user.id);
  };

  loadUser();

  const {
    data: { subscription },
  } = supabase.auth.onAuthStateChange((_event, session) => {
    if (!isMounted) return;
    const id = session?.user?.id ?? null;
    setUserId(id);

    if (!id) {
      router.push("/");
    }
  });

  return () => {
    isMounted = false;
    subscription.unsubscribe();
  };
}, [router]);


  // LOAD DATA
  useEffect(() => {
    if (!userId || !groupId) return;
    loadGroupAndData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, groupId]);

  async function loadGroupAndData() {
    setLoading(true);

    // group
    const { data: group, error: groupError } = await supabase
      .from("groups")
      .select("id, name, invite_code")
      .eq("id", groupId)
      .single();

    if (groupError || !group) {
      console.error(groupError);
      setGroupName("Nepoznata grupa ili nemaš pristup");
      setInviteCode(null);
      setLoading(false);
      return;
    }

    setGroupName(group.name);
    setInviteCode(group.invite_code);

    // members
    const { count: members } = await supabase
      .from("group_members")
      .select("*", { count: "exact", head: true })
      .eq("group_id", groupId);

    setMemberCount(members ?? 0);

    // posts
    const { data: postsRaw, error: postsError } = await supabase
      .from("posts")
      .select("id, content, status, created_at, post_approvals(user_id)")
      .eq("group_id", groupId)
      .order("created_at", { ascending: false });

    if (postsError) {
      console.error(postsError);
      setPosts([]);
    } else {
      const mapped: PostWithMeta[] =
        postsRaw?.map((p: any) => {
          const approvals = p.post_approvals ?? [];
          return {
            id: p.id,
            content: p.content,
            status: p.status,
            created_at: p.created_at,
            approvalsCount: approvals.length,
            userHasVoted: approvals.some(
              (a: any) => a.user_id === userId
            ),
          };
        }) ?? [];
      setPosts(mapped);
    }

    // chat
    const { data: messagesRaw, error: messagesError } = await supabase
      .from("group_messages")
      .select("id, content, sender_id, created_at")
      .eq("group_id", groupId)
      .order("created_at", { ascending: true });

    if (messagesError) {
      console.error("messagesError:", messagesError.message, messagesError);
      setMessages([]);
    } else {
      setMessages((messagesRaw ?? []) as ChatMessage[]);
    }

    setLoading(false);
  }

 // REALTIME CHAT
useEffect(() => {
  // 🔑 čekamo i groupId i userId da budemo sigurni da postoji session
  if (!groupId || !userId) return;

  const channel = supabase
    .channel(`group-messages-${groupId}`)
    .on(
      "postgres_changes",
      {
        event: "INSERT",
        schema: "public",
        table: "group_messages",
        filter: `group_id=eq.${groupId}`,
      },
      (payload) => {
        const newMsg = payload.new as ChatMessage;
        setMessages((prev) => [...prev, newMsg]);
      }
    )
    .subscribe((status) => {
      console.log("🔌 Realtime status:", status);
    });

  return () => {
    supabase.removeChannel(channel);
  };
}, [groupId, userId]); // 👈 dodali userId u dependency listu


  // CREATE POST (trenutak)
  async function handleCreatePost(e: React.FormEvent) {
    e.preventDefault();
    if (!newPost.trim() || !userId) return;

    setSending(true);
    setSendError(null);

    try {
      const baseText = newPost.trim();
      const finalText = await transformWithAI(baseText, momentPersona);

      const { error } = await supabase.from("posts").insert({
        group_id: groupId,
        author_id: userId,
        content: finalText,
      });

      if (error) {
        console.error(error);
        throw new Error(error.message);
      }

      setNewPost("");
      await loadGroupAndData();
    } catch (err: any) {
      setSendError(err.message ?? "Neuspjelo slanje posta.");
    } finally {
      setSending(false);
    }
  }

  // SEND CHAT (poruka s AI personom)
  async function handleSendMessage(e: React.FormEvent) {
    e.preventDefault();
    if (!chatInput.trim() || !userId) return;

    const base = chatInput.trim();
    setChatInput("");
    setSendingChat(true);

    try {
      const finalContent = await transformWithAI(base, chatPersona);

      const { error } = await supabase.from("group_messages").insert({
        group_id: groupId,
        sender_id: userId,
        content: finalContent,
      });

      if (error) {
        console.error(error);
      }
    } finally {
      setSendingChat(false);
    }
  }

  // APPROVE
  async function handleApprove(postId: string) {
    if (!userId) return;

    try {
      const { error } = await supabase.from("post_approvals").insert({
        post_id: postId,
        user_id: userId,
      });

      if (error) {
        if ((error as any).code === "23505") return;
        console.error(error);
      }

      await checkThresholdAndUpdate(postId);
      await loadGroupAndData();
    } catch (err) {
      console.error(err);
    }
  }

  async function checkThresholdAndUpdate(postId: string) {
    const { count: approvalsCount } = await supabase
      .from("post_approvals")
      .select("*", { count: "exact", head: true })
      .eq("post_id", postId);

    const votes = approvalsCount ?? 0;
    const threshold = Math.max(2, Math.ceil(0.2 * memberCount));
    if (memberCount === 0) return;

    if (votes >= threshold) {
      await supabase
        .from("posts")
        .update({ status: "on_feed" })
        .eq("id", postId);
    }
  }

  const timelinePosts = posts;
  const feedPosts = posts.filter((p) => p.status === "on_feed");

  return (
    <main className="min-h-screen bg-[#020617] text-slate-50 flex justify-center px-3 sm:px-4 py-4 sm:py-6">
      <div className="w-full max-w-5xl space-y-5 sm:space-y-6">
        {/* HEADER */}
        <header className="rounded-2xl border border-white/10 bg-gradient-to-r from-sky-500/15 via-purple-500/10 to-emerald-500/10 px-4 sm:px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-[0_20px_60px_rgba(15,23,42,0.9)]">
          <div>
            <p className="text-[11px] uppercase tracking-[0.3em] text-slate-300">
              grupa
            </p>
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight">
              {groupName ?? "Grupa"}
            </h1>
            {inviteCode && (
              <p className="text-[11px] text-slate-200/90 mt-1">
                Kod:{" "}
                <span className="font-mono bg-slate-900/70 px-2 py-0.5 rounded-lg">
                  {inviteCode}
                </span>{" "}
                · {memberCount}{" "}
                {memberCount === 1 ? "član" : "članova"}
              </p>
            )}
          </div>
          <button
            onClick={() => router.push("/dashboard")}
            className="self-start sm:self-auto rounded-full bg-slate-900/80 hover:bg-slate-800 px-3.5 py-1.5 text-[11px] font-medium text-slate-100 border border-white/15 transition"
          >
            ← Natrag na dashboard
          </button>
        </header>

        {/* MAIN GRID: CHAT + MOMENTI */}
        <div className="grid lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] gap-4 sm:gap-5">
          {/* LEFT: CHAT + NEW MOMENT */}
          <div className="space-y-4 sm:space-y-5">
            {/* CHAT */}
            <section className="rounded-2xl border border-white/10 bg-slate-900/90 p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold">
                    Chat kanala
                  </h2>
                  <p className="text-[11px] text-slate-400">
                    Discord-style flat poruke, sad i s likom. 😈
                  </p>
                </div>
                <span className="text-[11px] text-emerald-400 flex items-center gap-1">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  online
                </span>
              </div>

              {/* odabir personality za CHAT */}
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="text-slate-400">Chat persona:</span>
                <select
                  value={chatPersona}
                  onChange={(e) =>
                    setChatPersona(e.target.value as Persona)
                  }
                  className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-[11px] text-slate-100"
                >
                  <option value="normal">Normalno (ti)</option>
                  <option value="drunk">Pijani lik 🍺</option>
                  <option value="drama">Drama queen 😭</option>
                  <option value="clown">Šaljivi idiot 🤡</option>
                  <option value="boomerCaps">Caps-lock tata 🇭🇷</option>
                  <option value="toxicGamer">Toxic gamer 🎮☠️</option>
                  <option value="stoner">Stoner 🌿😶‍🌫️</option>
                  <option value="influencer">
                    Influencerica 💋✨
                  </option>
                  <option value="edgyTeen">Edgy teen 😈🖤</option>
                  <option value="sigmaGrinder">
                    Sigma grinder 💼😤
                  </option>
                </select>
              </div>

              <div className="rounded-xl bg-slate-950/90 border border-slate-800/90 overflow-hidden flex flex-col h-[320px] sm:h-[360px]">
                <div className="flex-1 overflow-y-auto px-3 py-2 space-y-1.5 text-[13px]">
                  {messages.length === 0 ? (
                    <p className="text-xs text-slate-500 mt-2">
                      Još nema poruka. Napiši nešto prvo. 💬
                    </p>
                  ) : (
                    messages.map((msg) => {
                      const mine = msg.sender_id === userId;
                      return (
                        <div
                          key={msg.id}
                          className="flex items-baseline gap-2"
                        >
                          <div className="h-6 w-6 rounded-full bg-slate-800 flex items-center justify-center text-[10px] text-slate-300 shrink-0">
                            {mine ? "TI" : "EK"}
                          </div>
                          <div className="flex-1 space-y-0.5">
                            <div className="flex items-center gap-1.5">
                              <span className="text-[12px] font-medium text-slate-100">
                                {mine ? "Ti" : "Ekipa"}
                              </span>
                              <span className="text-[10px] text-slate-500">
                                {new Date(
                                  msg.created_at
                                ).toLocaleTimeString([], {
                                  hour: "2-digit",
                                  minute: "2-digit",
                                })}
                              </span>
                            </div>
                            <p className="text-[13px] text-slate-100 whitespace-pre-line">
                              {msg.content}
                            </p>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                <form
                  onSubmit={handleSendMessage}
                  className="border-t border-slate-800/80 bg-slate-950/90 px-3 py-2 flex items-center gap-2"
                >
                  <input
                    type="text"
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    placeholder="Napiši nešto ekipi…"
                    className="flex-1 rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                  <button
                    type="submit"
                    disabled={sendingChat || !chatInput.trim()}
                    className="rounded-lg bg-sky-500/90 hover:bg-sky-400 px-3 py-2 text-[11px] font-semibold text-slate-950 transition disabled:opacity-50"
                  >
                    {sendingChat ? "Slanje…" : "Send"}
                  </button>
                </form>
              </div>
            </section>

            {/* NEW MOMENT */}
            <section className="rounded-2xl border border-white/10 bg-slate-900/90 p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold">
                    Baci trenutak (AI persona)
                  </h2>
                  <p className="text-[11px] text-slate-400">
                    Napiši normalno, a lik će to iskriviti kako treba.
                  </p>
                </div>
                <span className="text-[10px] text-sky-400 uppercase tracking-[0.18em]">
                  persona
                </span>
              </div>

              <form onSubmit={handleCreatePost} className="space-y-3">
                <textarea
                  value={newPost}
                  onChange={(e) => setNewPost(e.target.value)}
                  placeholder="Što se dogodilo? Novi meme, izlazak, drama…"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-xs text-slate-50 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500 min-h-[90px]"
                />

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <p className="text-[11px] text-slate-400">
                      Pišeš kao:
                    </p>
                    <select
                      value={momentPersona}
                      onChange={(e) =>
                        setMomentPersona(e.target.value as Persona)
                      }
                      className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-[11px] text-slate-100"
                    >
                      <option value="normal">Normalno (ti)</option>
                      <option value="drunk">Pijani lik 🍺</option>
                      <option value="drama">Drama queen 😭</option>
                      <option value="clown">Šaljivi idiot 🤡</option>
                      <option value="boomerCaps">
                        Caps-lock tata 🇭🇷
                      </option>
                      <option value="toxicGamer">Toxic gamer 🎮☠️</option>
                      <option value="stoner">Stoner 🌿😶‍🌫️</option>
                      <option value="influencer">
                        Influencerica 💋✨
                      </option>
                      <option value="edgyTeen">Edgy teen 😈🖤</option>
                      <option value="sigmaGrinder">
                        Sigma grinder 💼😤
                      </option>
                    </select>
                  </div>

                  <button
                    type="submit"
                    disabled={sending}
                    className="inline-flex items-center justify-center rounded-xl bg-emerald-500/90 hover:bg-emerald-400 px-4 py-2 text-[11px] font-semibold text-slate-950 transition disabled:opacity-60"
                  >
                    {sending ? "Objavljujem…" : "Objavi trenutak"}
                  </button>
                </div>

                {sendError && (
                  <p className="text-[11px] text-red-400">{sendError}</p>
                )}
              </form>
            </section>
          </div>

          {/* RIGHT: TIMELINE + FEED */}
          <div className="space-y-4 sm:space-y-5">
            {/* TIMELINE */}
            <section className="rounded-2xl border border-white/10 bg-slate-900/90 p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold">Timeline ekipe</h2>
                <span className="text-[10px] text-slate-400 uppercase tracking-[0.16em]">
                  svi trenuci
                </span>
              </div>

              {loading ? (
                <p className="text-sm text-slate-400">Učitavanje…</p>
              ) : timelinePosts.length === 0 ? (
                <p className="text-sm text-slate-400">
                  Još nema postova. Budi prvi koji će nešto baciti. 😈
                </p>
              ) : (
                <ul className="space-y-2.5">
                  {timelinePosts.map((post) => (
                    <li
                      key={post.id}
                      className="rounded-xl border border-slate-800 bg-slate-950 px-3 py-2.5 text-[13px]"
                    >
                      <p className="text-slate-100 whitespace-pre-line leading-snug">
                        {post.content}
                      </p>
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                        <span>
                          {new Date(
                            post.created_at
                          ).toLocaleString()}
                        </span>
                        <div className="flex items-center gap-3">
                          <span>
                            ⭐ {post.approvalsCount} glasova
                          </span>
                          {post.status === "on_feed" ? (
                            <span className="text-emerald-400 font-medium">
                              Na glavnom feedu
                            </span>
                          ) : post.userHasVoted ? (
                            <span className="text-sky-400">
                              Glasao si ✔
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                handleApprove(post.id)
                              }
                              className="text-sky-400 hover:text-sky-300 underline underline-offset-2"
                            >
                              Predloži za feed
                            </button>
                          )}
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* FEED */}
            <section className="rounded-2xl border border-emerald-600 bg-gradient-to-b from-emerald-950/90 to-slate-950/90 p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-emerald-100">
                  Glavni feed ekipe ⭐
                </h2>
                <span className="text-[10px] text-emerald-300 uppercase tracking-[0.16em]">
                  20%+ glasova
                </span>
              </div>

              {feedPosts.length === 0 ? (
                <p className="text-sm text-emerald-200/80">
                  Kad 20% ekipe digne glasove za neki trenutak, završit će
                  ovdje kao highlight.
                </p>
              ) : (
                <ul className="space-y-2.5">
                  {feedPosts.map((post) => (
                    <li
                      key={post.id}
                      className="rounded-xl border border-emerald-600/80 bg-emerald-900 px-3 py-2.5 text-[13px]"
                    >
                      <p className="text-emerald-50 whitespace-pre-line leading-snug">
                        {post.content}
                      </p>
                      <div className="mt-2 flex items-center justify-between text-[11px] text-emerald-200/80">
                        <span>
                          Na feedu od{" "}
                          {new Date(
                            post.created_at
                          ).toLocaleString()}
                        </span>
                        <span>⭐ {post.approvalsCount} glasova</span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      </div>
    </main>
  );
}
