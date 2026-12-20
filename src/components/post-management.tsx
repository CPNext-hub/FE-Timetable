"use client";

import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { createPost, getPost, listPosts } from "@/services/post-management-api";
import { apiUrl, postsApi, sendRequest } from "@/services/posts-api";
import type { ApiRequest, Post, PostPatch } from "@/types/post";

// Shared by FE1 and FE2: keeps the latest API request and response visible in the log.
type Log = { method: string; url: string; body?: unknown; status: number; data: unknown };

export function PostManagement() {
  // Shared data and selection state used by FE1 editor and FE2 list/create.
  const [posts, setPosts] = useState<Post[]>([]);
  // FE2: stores created posts locally because JSONPlaceholder does not persist POST.
  const [local, setLocal] = useState<Post[]>([]);
  const [selected, setSelected] = useState<Post | null>(null);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  // FE1: delete confirmation state.
  const [confirmDelete, setConfirmDelete] = useState(false);
  // FE2: create form and request state.
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");
  const [newTitle, setNewTitle] = useState("");
  const [newBody, setNewBody] = useState("");
  const [userId, setUserId] = useState(1);
  const [log, setLog] = useState<Log | null>(null);
  const [version, setVersion] = useState(0);
  const [localSelection, setLocalSelection] = useState(false);
  const detail = useRef<AbortController | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);

  function select(post: Post | null, isLocal = false) {
    setSelected(post);
    setLocalSelection(isLocal);
    setTitle(post?.title ?? "");
    setBody(post?.body ?? "");
    setConfirmDelete(false);
  }

  // FE2: GET List from JSONPlaceholder when the page loads.
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const exchange = await listPosts(controller.signal);
        if (controller.signal.aborted) return;
        setLog({ ...exchange.request, ...exchange.response });
        if (!exchange.response.ok || !Array.isArray(exchange.response.data)) throw new Error("Invalid response");
        const items = exchange.response.data;
        setPosts(items);
        setLocal([]);
        select(items[0] ?? null);
      } catch {
        if (!controller.signal.aborted) setError("โหลดข้อมูลไม่สำเร็จ กรุณาลองใหม่");
      } finally {
        if (!controller.signal.aborted) setBusy(false);
      }
    }
    void load();
    return () => { controller.abort(); detail.current?.abort(); };
  }, [version]);

  useEffect(() => {
    if (creating && !dialog.current?.open) dialog.current?.showModal();
    if (!creating && dialog.current?.open) dialog.current.close();
  }, [creating]);

  function reload() {
    detail.current?.abort();
    setBusy(true);
    setError("");
    setNotice("");
    setVersion((v) => v + 1);
  }

  // FE2: GET selected post details. Locally created posts have no persistent detail endpoint.
  async function choose(post: Post, isLocal: boolean) {
    detail.current?.abort();
    select(post, isLocal);
    setError("");
    setNotice("");
    if (isLocal) return;
    const controller = new AbortController();
    detail.current = controller;
    setBusy(true);
    try {
      const exchange = await getPost(post.id, controller.signal);
      if (controller.signal.aborted) return;
      setLog({ ...exchange.request, ...exchange.response });
      if (!exchange.response.ok || !exchange.response.data) throw new Error("Invalid response");
      select(exchange.response.data);
    } catch {
      if (!controller.signal.aborted) setError("โหลดรายละเอียดไม่สำเร็จ");
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  // FE1: update, patch, and delete actions for the selected post.
  async function mutate(method: "PUT" | "PATCH" | "DELETE") {
    if (!selected || busy) return;
    if (method !== "DELETE" && (!title.trim() || !body.trim())) {
      setError("กรุณากรอก Title และ Body");
      return;
    }
    const changes: PostPatch = {};
    if (title !== selected.title) changes.title = title;
    if (body !== selected.body) changes.body = body;
    if (method === "PATCH" && !Object.keys(changes).length) {
      setError("ยังไม่มีข้อมูลที่เปลี่ยนแปลงสำหรับ PATCH");
      return;
    }
    setError("");
    setNotice("");
    if (localSelection) {
      const updated = { ...selected, ...changes };
      setLocal((items) => method === "DELETE" ? items.filter((p) => p !== selected) : items.map((p) => p === selected ? updated : p));
      select(method === "DELETE" ? null : updated, method !== "DELETE");
      setNotice("ปรับรายการที่สร้างในหน้านี้แล้ว");
      return;
    }
    const request: ApiRequest = {
      method, path: postsApi.byId(selected.id),
      body: method === "PUT" ? { ...selected, title, body } : method === "PATCH" ? changes : undefined,
    };
    setBusy(true);
    try {
      const result = await sendRequest<Post>(request);
      setLog({ method, url: apiUrl(request.path), body: request.body, status: result.status, data: result.data });
      if (!result.ok) throw new Error("Request failed");
      if (method === "DELETE") {
        const remaining = posts.filter((p) => p.id !== selected.id);
        setPosts(remaining);
        select(remaining[0] ?? null);
      } else {
        if (!result.data || result.data.id !== selected.id) throw new Error("Invalid response");
        const updated = result.data;
        setPosts((items) => items.map((p) => p.id === updated.id ? updated : p));
        select(updated);
      }
      setNotice(method + " สำเร็จในหน้านี้");
    } catch {
      setError("ทำรายการไม่สำเร็จ กรุณาลองใหม่");
    } finally {
      setBusy(false);
    }
  }

  // FE2: create a post and add the returned response to the local list.
  async function submitCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !newTitle.trim() || !newBody.trim()) return;
    setBusy(true);
    setError("");
    setCreateError("");
    setNotice("");
    try {
      const exchange = await createPost({ title: newTitle.trim(), body: newBody.trim(), userId });
      setLog({ ...exchange.request, ...exchange.response });
      if (!exchange.response.ok || !exchange.response.data) throw new Error("Create failed");
      const post = exchange.response.data;
      setLocal((items) => [post, ...items]);
      setQuery("");
      select(post, true);
      setCreating(false);
      setNotice("สร้าง Post สำเร็จในหน้านี้");
    } catch {
      setCreateError("สร้าง Post ไม่สำเร็จ กรุณาลองใหม่");
    } finally {
      setBusy(false);
    }
  }

  const items = [...local.map((post) => ({ post, local: true })), ...posts.map((post) => ({ post, local: false }))];
  const filtered = items.filter(({ post }) => (post.title + " " + post.id).toLowerCase().includes(query.trim().toLowerCase()));

  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-8">
      <header className="mb-8">
        <p className="text-sm font-semibold text-indigo-700">FE · API DEMO</p>
        <h1 className="mt-2 text-3xl font-bold text-slate-900">Post Manager</h1>
        <p className="mt-2 text-slate-600">ดู สร้าง แก้ไข และลบข้อมูลจาก JSONPlaceholder</p>
      </header>
      {error && <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-red-800">{error}</p>}
      {notice && <p role="status" className="mb-4 rounded-lg bg-emerald-50 p-3 text-emerald-800">{notice}</p>}
      {/* FE2: searchable post list and Create entry point. */}
      <div className="grid gap-5 lg:grid-cols-[280px_1fr]">
        <aside className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-semibold text-slate-900">รายการ Posts</h2>
            <button type="button" onClick={reload} disabled={busy} className="text-sm font-medium text-indigo-700 disabled:opacity-50">โหลดใหม่</button>
          </div>
          <input aria-label="ค้นหา Posts" placeholder="Search posts..." value={query} onChange={(event) => setQuery(event.target.value)}
            className="mt-4 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <button type="button" disabled={busy} onClick={() => { setNewTitle(""); setNewBody(""); setCreateError(""); setCreating(true); }}
            className="mt-3 w-full rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">+ Create New Post</button>
          <div className="mt-4 max-h-[65vh] space-y-2 overflow-auto">
            {busy && !items.length && <p className="text-sm text-slate-500">กำลังโหลด...</p>}
            {!busy && !filtered.length && <p className="text-sm text-slate-500">ไม่มีรายการ</p>}
            {filtered.map(({ post, local: isLocal }, index) => (
              <button key={(isLocal ? "local-" : "post-") + post.id + "-" + index} type="button" disabled={busy}
                aria-pressed={(isLocal ? selected === post && localSelection : selected?.id === post.id && !localSelection)} onClick={() => void choose(post, isLocal)}
                className={"w-full rounded-lg border p-3 text-left text-sm disabled:opacity-60 " + ((isLocal ? selected === post && localSelection : selected?.id === post.id && !localSelection) ? "border-indigo-300 bg-indigo-50 text-indigo-900" : "border-slate-200 hover:bg-slate-50")}>
                <span className="block text-xs font-semibold text-slate-500">ID {post.id} · User {post.userId}</span>
                <span className="mt-1 block">{post.title}</span>
              </button>
            ))}
          </div>
        </aside>
        {/* FE1: selected post editor with PUT, PATCH, and DELETE. */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
          <h2 className="text-xl font-semibold text-slate-900">แก้ไข Post</h2>
          {selected ? (
            <div className="mt-5 space-y-4">
              <p className="text-sm text-slate-500">Post ID: {selected.id} · User ID: {selected.userId}</p>
              <label className="block text-sm font-medium text-slate-700">Title
                <input value={title} onChange={(event) => setTitle(event.target.value)} disabled={busy}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-base" />
              </label>
              <label className="block text-sm font-medium text-slate-700">Body
                <textarea value={body} onChange={(event) => setBody(event.target.value)} disabled={busy} rows={6}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-base" />
              </label>
              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={busy} onClick={() => void mutate("PUT")} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Update (PUT)</button>
                <button type="button" disabled={busy} onClick={() => void mutate("PATCH")} className="rounded-lg border border-indigo-300 px-4 py-2 text-sm font-semibold text-indigo-700 disabled:opacity-50">Patch</button>
                <button type="button" disabled={busy} onClick={() => setConfirmDelete(true)} className="rounded-lg border border-red-300 px-4 py-2 text-sm font-semibold text-red-700 disabled:opacity-50">Delete</button>
              </div>
              {confirmDelete && <div className="rounded-lg bg-red-50 p-3 text-sm text-red-800">
                <p>ยืนยันการลบ Post นี้หรือไม่?</p>
                <div className="mt-2 flex gap-3">
                  <button type="button" disabled={busy} onClick={() => void mutate("DELETE")} className="font-semibold underline">ยืนยันลบ</button>
                  <button type="button" onClick={() => setConfirmDelete(false)} className="underline">ยกเลิก</button>
                </div>
              </div>}
            </div>
          ) : <p className="mt-4 text-sm text-slate-500">เลือกรายการเพื่อแก้ไข</p>}
        </section>
      </div>
      {/* Shared API log displays request and response for either FE1 or FE2 action. */}
      <section className="mt-5 rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        <h2 className="text-xl font-semibold text-slate-900">API Log</h2>
        {log ? <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div><h3 className="text-sm font-semibold text-slate-700">Request</h3>
            <p className="mt-2 break-all font-mono text-xs text-indigo-700">{log.method} {log.url}</p>
            <pre className="mt-2 overflow-auto rounded-lg bg-slate-100 p-3 text-xs">{JSON.stringify(log.body ?? null, null, 2)}</pre>
          </div>
          <div><h3 className="text-sm font-semibold text-slate-700">Response</h3>
            <p className="mt-2 text-xs text-slate-600">HTTP {log.status}</p>
            <pre className="mt-2 max-h-72 overflow-auto rounded-lg bg-slate-100 p-3 text-xs">{JSON.stringify(log.data, null, 2)}</pre>
          </div>
        </div> : <p className="mt-3 text-sm text-slate-500">ยังไม่มี request</p>}
      </section>
      <p className="mt-4 text-xs text-slate-500">JSONPlaceholder จำลองการสร้าง แก้ไข และลบ ข้อมูลจะไม่เปลี่ยนถาวร</p>
      {/* FE2: create form dialog. */}
      <dialog ref={dialog} onClose={() => setCreating(false)} onCancel={(event) => { if (busy) event.preventDefault(); }}
        className="m-auto w-[min(90%,480px)] rounded-xl border border-slate-200 bg-white p-6 text-slate-900 backdrop:bg-slate-900/40">
        <form onSubmit={(event) => void submitCreate(event)} className="space-y-4">
          <h2 className="text-xl font-semibold">Create New Post</h2>
          {createError && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{createError}</p>}
          <label className="block text-sm font-medium">Title
            <input required value={newTitle} onChange={(event) => setNewTitle(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
          </label>
          <label className="block text-sm font-medium">Body
            <textarea required rows={4} value={newBody} onChange={(event) => setNewBody(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
          </label>
          <label className="block text-sm font-medium">User
            <input required type="number" min={1} value={userId} onChange={(event) => setUserId(Number(event.target.value))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
          </label>
          <div className="flex gap-3">
            <button disabled={busy} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Create Post</button>
            <button type="button" disabled={busy} onClick={() => setCreating(false)} className="rounded-lg border border-slate-300 px-4 py-2 text-sm">ยกเลิก</button>
          </div>
        </form>
      </dialog>
    </main>
  );
}