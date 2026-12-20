"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import { createPost, getPost, listPosts } from "@/services/post-management-api";
import type { PostApiExchange } from "@/services/post-management-api";
import type { Post } from "@/types/post";
import styles from "./post-management.module.css";

type IconName = "posts" | "users" | "search" | "arrow" | "plus" | "close";

function Icon({ name }: { name: IconName }) {
  const paths: Record<IconName, React.ReactNode> = {
    posts: <><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5M8 12h8M8 16h6" /></>,
    users: <><path d="M16 20v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="10" cy="7" r="4" /><path d="M20 20v-2a4 4 0 0 0-3-3.9M16 3.2a4 4 0 0 1 0 7.6" /></>,
    search: <><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 4.5 4.5" /></>,
    arrow: <><path d="M4 12h15M14 7l5 5-5 5" /></>,
    plus: <path d="M12 5v14M5 12h14" />,
    close: <path d="m6 6 12 12M18 6 6 18" />,
  };
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>;
}

const PAGE_SIZE = 3;

export function PostManagement() {
  const [posts, setPosts] = useState<Post[]>([]);
  const [created, setCreated] = useState<Post[]>([]);
  const [query, setQuery] = useState("");
  const [visible, setVisible] = useState(PAGE_SIZE);
  const [loadVersion, setLoadVersion] = useState(0);
  const [loading, setLoading] = useState(true);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [dialog, setDialog] = useState<"details" | "create" | null>(null);
  const [selected, setSelected] = useState<Post | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [dialogError, setDialogError] = useState("");
  const [saving, setSaving] = useState(false);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [userId, setUserId] = useState(1);
  const [trace, setTrace] = useState<PostApiExchange<unknown> | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const detailController = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    // API GET List -> response data -> cards and statistics.
    async function load() {
      try {
        const exchange = await listPosts(controller.signal);
        if (controller.signal.aborted) return;
        setTrace(exchange);
        const data = exchange.response.data;
        if (!exchange.response.ok || !Array.isArray(data)) throw new Error("Invalid list response");
        setPosts(data);
        setCreated([]);
        setConnected(true);
      } catch {
        if (!controller.signal.aborted) {
          setConnected(false);
          setError("โหลดรายการไม่สำเร็จ กรุณาลองใหม่");
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [loadVersion]);

  useEffect(() => {
    const element = dialogRef.current;
    if (dialog && element && !element.open) element.showModal();
    if (!dialog && element?.open) element.close();
  }, [dialog]);

  useEffect(() => () => detailController.current?.abort(), []);

  const allPosts = useMemo(() => [...created, ...posts], [created, posts]);
  const userIds = useMemo(() => [...new Set(allPosts.map((post) => post.userId))].sort((a, b) => a - b), [allPosts]);
  const filtered = useMemo(() => {
    const search = query.trim().toLowerCase();
    return search ? allPosts.filter((post) =>
      post.title.toLowerCase().includes(search) || String(post.id).includes(search)) : allPosts;
  }, [allPosts, query]);

  function reload() {
    setError("");
    setNotice("");
    setLoading(true);
    setLoadVersion((version) => version + 1);
  }

  function closeDialog() {
    detailController.current?.abort();
    setDialog(null);
    setDialogError("");
    setDetailLoading(false);
  }

  async function openDetails(post: Post, isLocal: boolean) {
    detailController.current?.abort();
    setSelected(post);
    setDialogError("");
    setDialog("details");
    if (isLocal) return; // JSONPlaceholder does not persist created posts.
    const controller = new AbortController();
    detailController.current = controller;
    setDetailLoading(true);
    try {
      const exchange = await getPost(post.id, controller.signal);
      if (controller.signal.aborted) return;
      setTrace(exchange);
      if (!exchange.response.ok || !exchange.response.data) throw new Error("Invalid detail response");
      setSelected(exchange.response.data);
    } catch {
      if (!controller.signal.aborted) setDialogError("โหลดรายละเอียดไม่สำเร็จ");
    } finally {
      if (!controller.signal.aborted) setDetailLoading(false);
    }
  }

  function openCreate() {
    setTitle("");
    setBody("");
    setUserId(userIds[0] ?? 1);
    setDialogError("");
    setDialog("create");
  }

  async function submitCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || !title.trim() || !body.trim()) return;
    setSaving(true);
    setDialogError("");
    // Request: form values become the POST payload sent to the API adapter.
    const request = { title: title.trim(), body: body.trim(), userId };
    try {
      const exchange = await createPost(request);
      // Response: show the returned post immediately in the local list.
      setTrace(exchange);
      if (!exchange.response.ok || !exchange.response.data) throw new Error("Create failed");
      setCreated((current) => [exchange.response.data as Post, ...current]);
      setQuery("");
      setVisible(PAGE_SIZE);
      setNotice("สร้าง Post สำเร็จในหน้านี้");
      closeDialog();
    } catch {
      setDialogError("สร้าง Post ไม่สำเร็จ กรุณาลองใหม่");
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className={styles.screen}>
      <div className={styles.panel}>
        <header className={styles.header}>
          <h1>Post Management</h1>
          <span className={styles.connection + (connected ? " " + styles.connected : "")} role="status">
            <span className={styles.dot} />{loading ? "Connecting" : connected ? "API Connected" : "API Offline"}
          </span>
        </header>

        <section className={styles.stats} aria-label="Post statistics">
          <div className={styles.stat}><Icon name="posts" /><strong>{loading ? "—" : allPosts.length}</strong><span>Total Posts</span></div>
          <div className={styles.stat}><Icon name="users" /><strong>{loading ? "—" : userIds.length}</strong><span>Users</span></div>
        </section>

        {error && <div className={styles.error} role="alert">{error} <button type="button" onClick={reload}>ลองใหม่</button></div>}
        {notice && <p className={styles.notice} role="status">{notice}</p>}

        <section className={styles.listSection} aria-labelledby="posts-heading">
          <div className={styles.sectionHeading}><h2 id="posts-heading">Posts</h2><span className={styles.badge}>LIST</span></div>
          <label className={styles.search}>
            <Icon name="search" />
            <input value={query} onChange={(event) => { setQuery(event.target.value); setVisible(PAGE_SIZE); }}
              placeholder="Search posts..." aria-label="Search posts" />
          </label>
          <div className={styles.cards}>
            {loading && <p className={styles.muted}>กำลังโหลด Posts...</p>}
            {!loading && filtered.length === 0 && <p className={styles.muted}>ไม่พบ Posts</p>}
            {filtered.slice(0, visible).map((post) => {
              const isLocal = created.includes(post);
              return (
                <article key={isLocal ? "local-" + created.indexOf(post) : "post-" + post.id} className={styles.card}>
                  <div className={styles.cardMeta}><span>POST #{post.id}</span><span className={styles.userBadge}>USER {post.userId}</span></div>
                  <h3>{post.title}</h3>
                  <button type="button" className={styles.detailLink} onClick={() => void openDetails(post, isLocal)}>
                    View Details <Icon name="arrow" />
                  </button>
                </article>
              );
            })}
          </div>
          {filtered.length > visible && <button type="button" className={styles.more} onClick={() => setVisible((count) => count + PAGE_SIZE)}>Load more</button>}
        </section>

        <button type="button" className={styles.createButton} onClick={openCreate}><Icon name="plus" /> Create New Post</button>
        <p className={styles.footnote}>JSONPlaceholder จำลองการสร้าง Post ข้อมูลที่สร้างจะแสดงในหน้านี้จนกว่าจะโหลดใหม่</p>

        <details className={styles.log}>
          <summary>API Log</summary>
          {trace ? <div className={styles.logGrid}>
            <div><h3>Request</h3><pre>{JSON.stringify(trace.request, null, 2)}</pre></div>
            <div><h3>Response</h3><pre>{JSON.stringify(trace.response, null, 2)}</pre></div>
          </div> : <p className={styles.muted}>ยังไม่มี response</p>}
        </details>
      </div>

      <dialog ref={dialogRef} className={styles.dialog} onClose={closeDialog}
        onCancel={(event) => { if (saving) event.preventDefault(); }}>
        <div className={styles.dialogHeading}>
          <h2>{dialog === "create" ? "Create New Post" : "Post Details"}</h2>
          <button type="button" className={styles.close} aria-label="Close" disabled={saving} onClick={closeDialog}><Icon name="close" /></button>
        </div>
        {dialogError && <p className={styles.error} role="alert">{dialogError}</p>}
        {dialog === "details" && (detailLoading ? <p className={styles.muted}>กำลังโหลดรายละเอียด...</p> : selected && <div className={styles.details}>
          <p className={styles.muted}>POST #{selected.id} · USER {selected.userId}</p>
          <h3>{selected.title}</h3><p>{selected.body}</p>
        </div>)}
        {dialog === "create" && <form className={styles.form} onSubmit={(event) => void submitCreate(event)}>
          <label>Title<input required value={title} onChange={(event) => setTitle(event.target.value)} /></label>
          <label>Body<textarea required rows={5} value={body} onChange={(event) => setBody(event.target.value)} /></label>
          <label>User<select value={userId} onChange={(event) => setUserId(Number(event.target.value))}>
            {(userIds.length ? userIds : [1]).map((id) => <option key={id} value={id}>User {id}</option>)}
          </select></label>
          <button type="submit" className={styles.createButton} disabled={saving}>{saving ? "กำลังสร้าง..." : "Create Post"}</button>
        </form>}
      </dialog>
    </main>
  );
}