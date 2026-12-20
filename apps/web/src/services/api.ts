const API_BASE = import.meta.env.VITE_API_URL || '';

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API_BASE}/api/v1${path}`, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.message || `HTTP ${res.status}`);
  }

  return res.json();
}

export const api = {
  // Auth
  me: () => request<any>('/auth/me'),
  logout: () => request('/auth/logout', { method: 'POST' }),

  // Discovery
  searchUsers: (q: string) => request<{ items: any[] }>(`/discovery/search?q=${encodeURIComponent(q)}`),

  // Users
  getUser: (id: string) => request<any>(`/users/${id}`),
  updateProfile: (data: { displayName?: string; bio?: string }) =>
    request('/users/me', { method: 'PATCH', body: JSON.stringify(data) }),
  blockUser: (id: string) => request(`/users/${id}/block`, { method: 'POST' }),
  unblockUser: (id: string) => request(`/users/${id}/block`, { method: 'DELETE' }),

  // Conversations
  listConversations: () => request<any[]>('/conversations'),
  createDirect: (userId: string) =>
    request('/conversations/direct', { method: 'POST', body: JSON.stringify({ userId }) }),
  createGroup: (name: string, memberIds: string[]) =>
    request('/conversations/group', {
      method: 'POST',
      body: JSON.stringify({ name, memberIds }),
    }),
  getConversation: (id: string) => request<any>(`/conversations/${id}`),
  markConversationRead: (id: string) =>
    request(`/conversations/${id}/read`, { method: 'POST' }),

  // Messages
  listMessages: (conversationId: string, cursor?: string) =>
    request<{ items: any[]; nextCursor: string | null; hasMore: boolean }>(
      `/conversations/${conversationId}/messages${cursor ? `?cursor=${cursor}` : ''}`,
    ),
  sendMessage: (
    conversationId: string,
    data: {
      content?: string;
      type?: string;
      replyToId?: string;
      idempotencyKey?: string;
      attachments?: any[];
    },
  ) =>
    request(`/conversations/${conversationId}/messages`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  editMessage: (id: string, content: string) =>
    request(`/messages/${id}`, { method: 'PATCH', body: JSON.stringify({ content }) }),
  deleteMessage: (id: string, scope: 'me' | 'everyone' = 'me') =>
    request(`/messages/${id}?scope=${scope}`, { method: 'DELETE' }),
  deleteConversation: (id: string) =>
    request(`/conversations/${id}`, { method: 'DELETE' }),
  addReaction: (id: string, emoji: string) =>
    request(`/messages/${id}/reactions`, { method: 'POST', body: JSON.stringify({ emoji }) }),
  removeReaction: (id: string, emoji: string) =>
    request(`/messages/${id}/reactions/${encodeURIComponent(emoji)}`, { method: 'DELETE' }),

  // Media
  getUploadUrl: (data: {
    fileName: string;
    mimeType: string;
    sizeBytes: number;
    purpose: 'avatar' | 'attachment' | 'sticker';
  }) => request<any>('/media/upload-url', { method: 'POST', body: JSON.stringify(data) }),
  getDownloadUrl: (key: string) =>
    request<{ url: string }>(`/media/download-url?key=${encodeURIComponent(key)}`),

  // Notifications
  listNotifications: () => request<any>('/notifications'),
  markNotificationsRead: (ids?: string[]) =>
    request('/notifications/read', {
      method: 'POST',
      body: JSON.stringify({ notificationIds: ids }),
    }),

  // Calls
  getIceServers: () => request<{ iceServers: any[] }>('/calls/ice-servers'),
  initiateCall: (conversationId: string) =>
    request('/calls', { method: 'POST', body: JSON.stringify({ conversationId }) }),
  acceptCall: (id: string) => request(`/calls/${id}/accept`, { method: 'POST' }),
  rejectCall: (id: string) => request(`/calls/${id}/reject`, { method: 'POST' }),
  endCall: (id: string) => request(`/calls/${id}/end`, { method: 'POST' }),
  callHistory: () => request<any[]>('/calls/history'),

  // Location
  shareLocation: (data: {
    conversationId: string;
    latitude: number;
    longitude: number;
    label?: string;
  }) => request('/locations/share', { method: 'POST', body: JSON.stringify(data) }),

  // Health
  health: () => request<any>('/health'),
};
