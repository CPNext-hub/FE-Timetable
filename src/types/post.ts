// Response shape returned by the dummy Posts API.
export interface Post {
  id: number;
  userId: number;
  title: string;
  body: string;
}

// Request body for a partial update.
export type PostPatch = Partial<Pick<Post, "title" | "body">>;

export type ApiRequest = {
  method: "GET" | "PUT" | "PATCH" | "DELETE";
  path: string;
  body?: Post | PostPatch;
};

export type ApiResponse<T> = {
  status: number;
  ok: boolean;
  data: T | null;
};
