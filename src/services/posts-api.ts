import type { ApiRequest, ApiResponse } from "@/types/post";

// API base URL. Change this when the FE and BE agree on the real endpoint.
export const apiBaseUrl = (
  process.env.NEXT_PUBLIC_API_BASE_URL || "https://jsonplaceholder.typicode.com"
).replace(/\/$/, "");

export function apiUrl(path: string) {
  return `${apiBaseUrl}${path}`;
}

// API endpoints
export const postsApi = {
  list: "/posts?_limit=5",
  byId: (id: number) => `/posts/${id}`,
};

export async function sendRequest<T>(
  request: ApiRequest,
  signal?: AbortSignal,
): Promise<ApiResponse<T>> {
  // Request: HTTP method, URL and optional JSON body sent to the API.
  const response = await fetch(apiUrl(request.path), {
    method: request.method,
    headers: request.body ? { "Content-Type": "application/json" } : undefined,
    body: request.body ? JSON.stringify(request.body) : undefined,
    signal,
  });

  // Response: HTTP status and JSON returned by the API.
  const text = await response.text();
  const data = text ? (JSON.parse(text) as T) : null;
  return { status: response.status, ok: response.ok, data };
}
