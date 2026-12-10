import { apiClient } from './client'

export type NotificationSeverity = 'INFO' | 'SUCCESS' | 'WARNING' | 'ACTION'

export interface PortalNotificationItem {
  id: number
  role: 'FARMER' | 'BUYER' | 'ADMIN' | string
  type: string
  severity: NotificationSeverity | string
  title: string
  body: string
  action_url: string | null
  entity_type: string | null
  entity_id: number | null
  meta: Record<string, unknown> | null
  is_read: boolean
  read_at: string | null
  created_at: string | null
}

export interface NotificationsListResponse {
  data: PortalNotificationItem[]
  unread_count: number
  meta: {
    current_page: number
    last_page: number
    per_page: number
    total: number
  }
}

export interface MarkReadResponse {
  message: string
  data: PortalNotificationItem
  unread_count: number
}

export interface MarkAllReadResponse {
  message: string
  updated_count: number
  unread_count: number
}

export const notificationService = {
  async list(params?: { filter?: 'all' | 'unread'; per_page?: number; page?: number }): Promise<NotificationsListResponse> {
    const res = await apiClient.get<NotificationsListResponse>('/notifications', { params })
    return res.data
  },

  async getUnreadCount(): Promise<number> {
    const res = await apiClient.get<{ unread_count: number }>('/notifications/unread-count')
    return Number(res.data?.unread_count ?? 0)
  },

  async markAsRead(id: number): Promise<MarkReadResponse> {
    const res = await apiClient.patch<MarkReadResponse>(`/notifications/${id}/read`)
    return res.data
  },

  async markAllAsRead(): Promise<MarkAllReadResponse> {
    const res = await apiClient.patch<MarkAllReadResponse>('/notifications/read-all')
    return res.data
  },
}
