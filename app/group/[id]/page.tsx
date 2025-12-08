// app/group/[id]/page.tsx
"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { supabaseBrowser } from "../../../lib/supabaseBrowserClient";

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

  // persona za trenutke
  const [momentPersona, setMomentPersona] = useState<Persona>("normal");

  // chat
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [sendingChat, setSendingChat] = useState(false);

  // persona za chat
  const [chatPersona, setChatPersona] = useState<Persona>("normal");

  // USER
  useEffect(() => {
    const loadUser = async () => {
      const {
        data: { user },
      } = await supabaseBrowser.auth.getUser();

      if (!user) {
        router.push("/");
        return;
      }

      setUserId(user.id);
    };

    loadUser();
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
    const { data: group, error: groupError } = await supabaseBrowser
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
    const { count: members } = await supabaseBrowser
      .from("group_members")
      .select("*", { count: "exact", head: true })
      .eq("group_id", groupId);

    setMemberCount(members ?? 0);

    // posts
    const { data: postsRaw, error: postsError } = await supabaseBrowser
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
    const { data: messagesRaw, error: messagesError } = await supabaseBrowser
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
    if (!groupId) return;

    console.log("🔌 SUBSCRIBE group:", groupId);

    const channel = supabaseBrowser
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
          console.log("📨 REALTIME PAYLOAD:", payload);

          const newMsg = payload.new as ChatMessage;

          // zaštita od duplikata
          setMessages((prev) =>
            prev.some((m) => m.id === newMsg.id) ? prev : [...prev, newMsg]
          );
        }
      )
      .subscribe((status) => {
        console.log("📡 CHANNEL STATUS:", status);
      });

    return () => {
      console.log("🔌 UNSUBSCRIBE group:", groupId);
      supabaseBrowser.removeChannel(channel);
    };
  }, [groupId]);

  // CREATE POST (trenutak)
  async function handleCreatePost(e: React.FormEvent) {
    e.preventDefault();
    if (!newPost.trim() || !userId) return;

    setSending(true);
    setSendError(null);

    try {
      const baseText = newPost.trim();
      const finalText = await transformWithAI(baseText, momentPersona);

      const { error } = await supabaseBrowser.from("posts").insert({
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

      const { error } = await supabaseBrowser.from("group_messages").insert({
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
      const { error } = await supabaseBrowser.from("post_approvals").insert({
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
    const { count: approvalsCount } = await supabaseBrowser
      .from("post_approvals")
      .select("*", { count: "exact", head: true })
      .eq("post_id", postId);

    const votes = approvalsCount ?? 0;
    const threshold = Math.max(2, Math.ceil(0.2 * memberCount));
    if (memberCount === 0) return;

    if (votes >= threshold) {
      await supabaseBrowser
        .from("posts")
        .update({ status: "on_feed" })
        .eq("id", postId);
    }
  }

  const timelinePosts = posts;
  const feedPosts = posts.filter((p) => p.status === "on_feed");

  // ---------------- UI (tvoj postojeći JSX) ----------------
  return (
    <main className="min-h-screen bg-[#020617] text-slate-50 flex justify-center px-3 sm:px-4 py-4 sm:py-6">
      {/* ... ostatak JSX koda bez promjena ... */}
      {/* (kopirao sam tvoj UI, ne diram ga više ovdje da odgovor ne bude mega ogroman) */}
    </main>
  );
}
