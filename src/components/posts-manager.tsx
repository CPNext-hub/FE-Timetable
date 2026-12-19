"use client";

import { useEffect, useState } from "react";
import { apiUrl, postsApi, sendRequest } from "@/services/posts-api";
import type { ApiRequest, Post, PostPatch } from "@/types/post";

type Trace = {
  request: ApiRequest;
  response: { status: number; data: unknown } | null;
};

export function PostsManager() {
  const [posts, setPosts] = useState<Post[]>([]);
  const [selected, setSelected] = useState<Post | null>(null);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [trace, setTrace] = useState<Trace | null>(null);
  const [loadVersion, setLoadVersion] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    // API: GET /posts loads the initial list from JSONPlaceholder.
    const request: ApiRequest = { method: "GET", path: postsApi.list };

    async function load() {
      try {
        const result = await sendRequest<Post[]>(request, controller.signal);
        if (controller.signal.aborted) return;
        setTrace({ request, response: { status: result.status, data: result.data } });
        if (!result.ok || !Array.isArray(result.data)) {
          setError(`โหลดข้อมูลไม่สำเร็จ (HTTP ${result.status})`);
          return;
        }
        setPosts(result.data);
        const first = result.data[0] ?? null;
        setSelected(first);
        setTitle(first?.title ?? "");
        setBody(first?.body ?? "");
      } catch {
        if (!controller.signal.aborted) {
          setTrace({ request, response: null });
          setError("เชื่อมต่อ API ไม่สำเร็จ กรุณาลองใหม่");
        }
      } finally {
        if (!controller.signal.aborted) setBusy(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [loadVersion]);

  function selectPost(post: Post | null) {
    setSelected(post);
    setTitle(post?.title ?? "");
    setBody(post?.body ?? "");
    setConfirmDelete(false);
  }

  function reload() {
    setBusy(true);
    setError("");
    setNotice("");
    setLoadVersion((version) => version + 1);
  }

  async function mutate(method: "PUT" | "PATCH" | "DELETE") {
    if (!selected || busy) return;
    const changes: PostPatch = {};
    if (title !== selected.title) changes.title = title;
    if (body !== selected.body) changes.body = body;
    if (method !== "DELETE" && (!title.trim() || !body.trim())) {
      setError("กรุณากรอก Title และ Body");
      return;
    }
    if (method === "PATCH" && Object.keys(changes).length === 0) {
      setError("ยังไม่มีข้อมูลที่เปลี่ยนแปลงสำหรับ PATCH");
      return;
    }

    // API: PUT replaces the post, PATCH sends changed fields, DELETE removes it.
    // Request: PUT sends the full post; PATCH sends only the changed fields.
    const request: ApiRequest = {
      method,
      path: postsApi.byId(selected.id),
      body: method === "PUT" ? { ...selected, title, body } : method === "PATCH" ? changes : undefined,
    };
    setBusy(true);
    setError("");
    setNotice("");
    setTrace({ request, response: null });
    try {
      const result = await sendRequest<Post>(request);
      // Response: display the actual status and body returned by the dummy API.
      setTrace({ request, response: { status: result.status, data: result.data } });
      if (!result.ok) {
        setError(`ทำรายการไม่สำเร็จ (HTTP ${result.status})`);
        return;
      }
      if (method === "DELETE") {
        const remaining = posts.filter((post) => post.id !== selected.id);
        setPosts(remaining);
        selectPost(remaining[0] ?? null);
      } else if (result.data?.id === selected.id) {
        const updated = result.data;
        setPosts((current) => current.map((post) => post.id === updated.id ? updated : post));
        selectPost(updated);
      } else {
        setError("รูปแบบ response ไม่ตรงกับ Post ที่คาดไว้");
        return;
      }
      setNotice(`${method} สำเร็จในหน้าจอนี้`);
      setConfirmDelete(false);
    } catch {
      setError("เชื่อมต่อ API หรืออ่าน response ไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-8">
      <header className="mb-8">
        <p className="text-sm font-semibold text-indigo-700">FE · API DEMO</p>
        <h1 className="mt-2 text-3xl font-bold text-slate-900">Post Manager</h1>
        <p className="mt-2 text-slate-600">ทดลองแก้ไขและลบข้อมูลจาก JSONPlaceholder</p>
      </header>

      {error && <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-red-800">{error}</p>}
      {notice && <p role="status" className="mb-4 rounded-lg bg-emerald-50 p-3 text-emerald-800">{notice}</p>}

      <div className="grid gap-5 lg:grid-cols-[280px_1fr]">
        <aside className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-semibold text-slate-900">รายการ Posts</h2>
            <button type="button" onClick={reload} disabled={busy} className="text-sm font-medium text-indigo-700 disabled:opacity-50">โหลดใหม่</button>
          </div>
          <div className="mt-4 space-y-2">
            {busy && posts.length === 0 && <p className="text-sm text-slate-500">กำลังโหลด...</p>}
            {!busy && posts.length === 0 && <p className="text-sm text-slate-500">ไม่มีรายการ</p>}
            {posts.map((post) => (
              <button key={post.id} type="button" disabled={busy} aria-pressed={selected?.id === post.id}
                onClick={() => { selectPost(post); setError(""); setNotice(""); }}
                className={`w-full rounded-lg border p-3 text-left text-sm disabled:opacity-60 ${selected?.id === post.id ? "border-indigo-300 bg-indigo-50 text-indigo-900" : "border-slate-200 hover:bg-slate-50"}`}>
                <span className="block text-xs font-semibold text-slate-500">ID {post.id}</span>
                <span className="mt-1 block">{post.title}</span>
              </button>
            ))}
          </div>
        </aside>

        <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
          <h2 className="text-xl font-semibold text-slate-900">แก้ไข Post</h2>
          {selected ? (
            <div className="mt-5 space-y-4">
              <p className="text-sm text-slate-500">Post ID: {selected.id} · User ID: {selected.userId}</p>
              <label className="block text-sm font-medium text-slate-700">
                Title
                <input value={title} onChange={(event) => setTitle(event.target.value)} disabled={busy}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-base" />
              </label>
              <label className="block text-sm font-medium text-slate-700">
                Body
                <textarea value={body} onChange={(event) => setBody(event.target.value)} disabled={busy} rows={6}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-base" />
              </label>
              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={busy} onClick={() => void mutate("PUT")} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Update (PUT)</button>
                <button type="button" disabled={busy} onClick={() => void mutate("PATCH")} className="rounded-lg border border-indigo-300 px-4 py-2 text-sm font-semibold text-indigo-700 disabled:opacity-50">Patch</button>
                <button type="button" disabled={busy} onClick={() => setConfirmDelete(true)} className="rounded-lg border border-red-300 px-4 py-2 text-sm font-semibold text-red-700 disabled:opacity-50">Delete</button>
              </div>
              {confirmDelete && (
                <div className="rounded-lg bg-red-50 p-3 text-sm text-red-800">
                  <p>ยืนยันการลบ Post นี้หรือไม่?</p>
                  <div className="mt-2 flex gap-3">
                    <button type="button" disabled={busy} onClick={() => void mutate("DELETE")} className="font-semibold underline">ยืนยันลบ</button>
                    <button type="button" disabled={busy} onClick={() => setConfirmDelete(false)} className="underline">ยกเลิก</button>
                  </div>
                </div>
              )}
            </div>
          ) : <p className="mt-4 text-sm text-slate-500">เลือกรายการเพื่อแก้ไข</p>}
        </section>
      </div>

      <section className="mt-5 rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        <h2 className="text-xl font-semibold text-slate-900">API Log</h2>
        {trace ? (
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-700">Request</h3>
              <p className="mt-2 break-all font-mono text-xs text-indigo-700">{trace.request.method} {apiUrl(trace.request.path)}</p>
              <pre className="mt-2 overflow-auto rounded-lg bg-slate-100 p-3 text-xs">{JSON.stringify(trace.request.body ?? null, null, 2)}</pre>
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-700">Response</h3>
              <p className="mt-2 text-xs text-slate-600">{trace.response ? `HTTP ${trace.response.status}` : busy ? "กำลังรอ response" : "ไม่มี response"}</p>
              <pre className="mt-2 max-h-72 overflow-auto rounded-lg bg-slate-100 p-3 text-xs">{JSON.stringify(trace.response?.data ?? null, null, 2)}</pre>
            </div>
          </div>
        ) : <p className="mt-3 text-sm text-slate-500">ยังไม่มี request</p>}
      </section>
      <p className="mt-4 text-xs text-slate-500">JSONPlaceholder จำลองผลการแก้ไขและลบ ข้อมูลบน API จะไม่เปลี่ยนถาวร</p>
    </main>
  );
}
