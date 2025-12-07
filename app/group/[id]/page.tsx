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

  const [persona, setPersona] = useState<Persona>("normal");

  // CHAT state
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [sendingChat, setSendingChat] = useState(false);

  // Učitaj usera
  useEffect(() => {
    const load = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        router.push("/");
        return;
      }

      setUserId(user.id);
    };

    load();
  }, [router]);

  // Učitaj grupu + članove + postove + chat poruke
  useEffect(() => {
    if (!userId || !groupId) return;
    loadGroupAndData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, groupId]);

  async function loadGroupAndData() {
    setLoading(true);

    // grupa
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

    // broj članova
    const { count: members } = await supabase
      .from("group_members")
      .select("*", { count: "exact", head: true })
      .eq("group_id", groupId);

    setMemberCount(members ?? 0);

    // POSTOVI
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

    // CHAT PORUKE
    const { data: messagesRaw, error: messagesError } = await supabase
      .from("group_messages")
      .select("id, content, sender_id, created_at")
      .eq("group_id", groupId)
      .order("created_at", { ascending: true });

    if (messagesError) {
      console.error(messagesError);
      setMessages([]);
    } else {
      setMessages((messagesRaw ?? []) as ChatMessage[]);
    }

    setLoading(false);
  }

  // 🔴 REALTIME SUBSCRIPTION ZA CHAT
  useEffect(() => {
    if (!groupId) return;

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
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [groupId]);

  // Kreiranje novog posta (timeline + feed)
  async function handleCreatePost(e: React.FormEvent) {
    e.preventDefault();
    if (!newPost.trim() || !userId) return;

    setSending(true);
    setSendError(null);

    try {
      const baseText = newPost.trim();
      const finalText = await transformWithAI(baseText, persona);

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

  // Slanje chat poruke
  async function handleSendMessage(e: React.FormEvent) {
    e.preventDefault();
    if (!chatInput.trim() || !userId) return;

    const content = chatInput.trim();
    setChatInput("");
    setSendingChat(true);

    try {
      const { error } = await supabase.from("group_messages").insert({
        group_id: groupId,
        sender_id: userId,
        content,
      });

      if (error) {
        console.error(error);
      }
      // ne moramo ručno dodati u state – Realtime će ju pushat
    } finally {
      setSendingChat(false);
    }
  }

  // Glasanje da ide na feed
  async function handleApprove(postId: string) {
    if (!userId) return;

    try {
      const { error } = await supabase.from("post_approvals").insert({
        post_id: postId,
        user_id: userId,
      });

      if (error) {
        if ((error as any).code === "23505") {
          return;
        }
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
    <main className="min-h-screen px-4 py-6 flex justify-center">
      <div className="w-full max-w-3xl space-y-8">
        <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-slate-400">
              grupa
            </p>
            <h1 className="text-2xl font-semibold tracking-tight">
              {groupName ?? "Grupa"}
            </h1>
            {inviteCode && (
              <p className="text-xs text-slate-500 mt-1">
                Kod za ekipu:{" "}
                <span className="font-mono text-slate-200">
                  {inviteCode}
                </span>{" "}
                · Članova: {memberCount}
              </p>
            )}
          </div>
          <button
            onClick={() => router.push("/dashboard")}
            className="text-xs text-slate-400 hover:text-slate-200 underline underline-offset-4"
          >
            ← Natrag na dashboard
          </button>
        </header>

        {/* CHAT SEKCIJA */}
        <section className="border border-slate-800 bg-slate-900/60 rounded-2xl p-5 space-y-3">
          <h2 className="text-sm font-semibold text-slate-100">
            Chat ekipe (messenger)
          </h2>

          <div className="flex flex-col gap-3 text-sm">
            <div className="max-h-80 min-h-[160px] overflow-y-auto space-y-2 pr-1">
              {messages.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Još nema poruka. Napiši nešto prvo. 💬
                </p>
              ) : (
                messages.map((msg) => {
                  const mine = msg.sender_id === userId;
                  return (
                    <div
                      key={msg.id}
                      className={`flex ${
                        mine ? "justify-end" : "justify-start"
                      }`}
                    >
                      <div
                        className={`max-w-[80%] rounded-2xl px-3 py-2 text-xs ${
                          mine
                            ? "bg-sky-600 text-white rounded-br-sm"
                            : "bg-slate-800 text-slate-100 rounded-bl-sm"
                        }`}
                      >
                        <p className="whitespace-pre-line">{msg.content}</p>
                        <p className="mt-1 text-[9px] opacity-70 text-right">
                          {new Date(msg.created_at).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </p>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <form
              onSubmit={handleSendMessage}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Pošalji poruku ekipi..."
                className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
              <button
                type="submit"
                disabled={sendingChat || !chatInput.trim()}
                className="rounded-xl border border-sky-500 bg-sky-500/10 px-3 py-2 text-xs font-medium text-sky-100 hover:bg-sky-500/20 transition disabled:opacity-60"
              >
                {sendingChat ? "Slanje..." : "Pošalji"}
              </button>
            </form>
          </div>
        </section>

        {/* Novi post + AI persona */}
        <section className="border border-slate-800 bg-slate-900/60 rounded-2xl p-5 space-y-4">
          <h2 className="text-sm font-semibold text-slate-100">
            Napiši trenutak (AI persona)
          </h2>
          <form onSubmit={handleCreatePost} className="space-y-3 text-sm">
            <textarea
              value={newPost}
              onChange={(e) => setNewPost(e.target.value)}
              placeholder="Što se događa? Napiši normalno, a lik će to preoblikovat…"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-slate-50 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500 min-h-[80px]"
            />

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="space-y-1">
                <p className="text-xs text-slate-400">Pišeš kao:</p>
                <select
                  value={persona}
                  onChange={(e) => setPersona(e.target.value as Persona)}
                  className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-100"
                >
                  <option value="normal">Normalno (ti)</option>
                  <option value="drunk">Pijani lik 🍺</option>
                  <option value="drama">Drama queen 😭</option>
                  <option value="clown">Šaljivi idiot 🤡</option>
                  <option value="boomerCaps">Caps-lock tata 🇭🇷</option>
                  <option value="toxicGamer">Toxic gamer 🎮☠️</option>
                  <option value="stoner">Stoner 🌿😶‍🌫️</option>
                  <option value="influencer">Influencerica 💋✨</option>
                  <option value="edgyTeen">Edgy teen 😈🖤</option>
                  <option value="sigmaGrinder">Sigma grinder 💼😤</option>
                </select>
              </div>

              <button
                type="submit"
                disabled={sending}
                className="inline-flex items-center justify-center rounded-xl border border-sky-500 bg-sky-500/10 px-4 py-2 text-xs font-medium text-sky-100 hover:bg-sky-500/20 transition disabled:opacity-60"
              >
                {sending ? "Objavljujem..." : "Objavi trenutak"}
              </button>
            </div>

            {sendError && (
              <p className="text-xs text-red-400">{sendError}</p>
            )}
          </form>
        </section>

        {/* Timeline */}
        <section className="border border-slate-800 bg-slate-900/60 rounded-2xl p-5 space-y-4">
          <h2 className="text-sm font-semibold text-slate-100">
            Timeline ekipe
          </h2>

          {loading ? (
            <p className="text-sm text-slate-400">Učitavanje...</p>
          ) : timelinePosts.length === 0 ? (
            <p className="text-sm text-slate-400">
              Još nema postova. Budi prvi koji će nešto baciti. 😈
            </p>
          ) : (
            <ul className="space-y-3">
              {timelinePosts.map((post) => (
                <li
                  key={post.id}
                  className="rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2 text-sm"
                >
                  <p className="text-slate-100 whitespace-pre-line">
                    {post.content}
                  </p>
                  <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
                    <span>
                      {new Date(post.created_at).toLocaleString()}
                    </span>
                    <div className="flex items-center gap-3">
                      <span>⭐ {post.approvalsCount} glasova</span>
                      {post.status === "on_feed" ? (
                        <span className="text-emerald-400 font-semibold">
                          Na glavnom feedu
                        </span>
                      ) : post.userHasVoted ? (
                        <span className="text-sky-400">Glasao si ✔</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleApprove(post.id)}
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

        {/* Glavni feed */}
        <section className="border border-emerald-700 bg-emerald-950/50 rounded-2xl p-5 space-y-4">
          <h2 className="text-sm font-semibold text-emerald-100">
            Glavni feed ekipe ⭐
          </h2>

          {feedPosts.length === 0 ? (
            <p className="text-sm text-emerald-200/80">
              Još ništa nije prošlo prag (20% ekipe). Kad ekipa digne dovoljno
              glasova, trenutak završava ovdje.
            </p>
          ) : (
            <ul className="space-y-3">
              {feedPosts.map((post) => (
                <li
                  key={post.id}
                  className="rounded-xl border border-emerald-700 bg-emerald-950 px-3 py-2 text-sm"
                >
                  <p className="text-emerald-50 whitespace-pre-line">
                    {post.content}
                  </p>
                  <div className="mt-2 flex items-center justify-between text-[11px] text-emerald-300/80">
                    <span>
                      Na feedu od{" "}
                      {new Date(post.created_at).toLocaleString()}
                    </span>
                    <span>⭐ {post.approvalsCount} glasova</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}
