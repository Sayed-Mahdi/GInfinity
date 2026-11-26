import {request} from "@/lib/api";

export type SplitChatMessage = {
  id: number;
  sender_name: string;
  mine: boolean;
  body: string;
  created_at: string;
};
export type SplitChatPage = {messages: SplitChatMessage[]; unread_count: number; has_older: boolean};

export const splitChatApi = {
  list: (id: number, before?: number) => request<SplitChatPage>(`/api/split/groups/${id}/chat${before ? `?before=${before}` : ""}`),
  send: (id: number, body: string) => request<SplitChatMessage>(`/api/split/groups/${id}/chat`, {method: "POST", body: JSON.stringify({body})}),
  markRead: (id: number) => request<{unread_count:number}>(`/api/split/groups/${id}/chat/read`, {method: "POST"}),
  unread: (id: number) => request<{unread_count:number}>(`/api/split/groups/${id}/chat/unread`),
};
