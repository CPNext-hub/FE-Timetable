import type { Post } from "@/types/post";


const baseUrl = (process.env.NEXT_PUBLIC_POSTS_API_BASE_URL ||
  "https://jsonplaceholder.typicode.com").replace(/\/$/, "");

export const postEndpoints = {
  list: "/posts",
  get: (id: number) => "/posts/" + id,
  create: "/posts",
};

export type CreatePostRequest = Pick<Post, "title" | "body" | "userId">;
export type PostApiRequest = {
  method: "GET" | "POST";
  url: string;
  body?: CreatePostRequest;
};

export type PostApiExchange<T> = {
  request: PostApiRequest;
  response: { status: number; ok: boolean; data: T | null };
};

async function requestPosts<T>(
  method: PostApiRequest["method"],
  path: string,
  body?: CreatePostRequest,
  signal?: AbortSignal,
): Promise<PostApiExchange<T>> {
  // Request: method, endpoint URL and optional JSON payload sent to the API.
  const request: PostApiRequest = { method, url: baseUrl + path, ...(body ? { body } : {}) };
  const response = await fetch(request.url, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    signal,
  });

  // Response: HTTP status and JSON data returned by the API for the UI.
  const text = await response.text();
  const data = text ? JSON.parse(text) as T : null;
  return { request, response: { status: response.status, ok: response.ok, data } };
}

// API GET List: load all posts for the list, search and summary cards.
export function listPosts(signal?: AbortSignal) {
  return requestPosts<Post[]>("GET", postEndpoints.list, undefined, signal);
}

// API Get: load the selected post by ID.
export function getPost(id: number, signal?: AbortSignal) {
  return requestPosts<Post>("GET", postEndpoints.get(id), undefined, signal);
}

// API Create: send the new post to the configured API.
export function createPost(body: CreatePostRequest) {
  return requestPosts<Post>("POST", postEndpoints.create, body);
}
