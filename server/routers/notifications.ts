import { z } from "zod";
import { protectedProcedure, router } from "../_core/trpc";
import * as db from "../db";

export const notificationsRouter = router({
  /** Get current user's notifications (newest first, last 50) — for bell dropdown */
  list: protectedProcedure.query(async ({ ctx }) => {
    const all = await db.getNotificationsByUser(ctx.user.id);
    return all.slice(0, 50);
  }),

  /** Get full notification history (paginated, filterable) — for Notifications page */
  listAll: protectedProcedure
    .input(z.object({
      limit: z.number().int().min(1).max(200).default(100),
      offset: z.number().int().min(0).default(0),
      type: z.string().optional(),
      unreadOnly: z.boolean().optional(),
    }))
    .query(async ({ ctx, input }) => {
      const all = await db.getNotificationsByUser(ctx.user.id);
      let filtered = all;
      if (input.type) {
        filtered = filtered.filter(n => n.type === input.type);
      }
      if (input.unreadOnly) {
        filtered = filtered.filter(n => !n.isRead);
      }
      const total = filtered.length;
      const items = filtered.slice(input.offset, input.offset + input.limit);
      return { items, total };
    }),

  /** Get unread count for badge */
  unreadCount: protectedProcedure.query(async ({ ctx }) => {
    return db.getUnreadNotificationCount(ctx.user.id);
  }),

  /** Mark a single notification as read */
  markRead: protectedProcedure
    .input(z.object({ id: z.number().positive() }))
    .mutation(async ({ input, ctx }) => {
      await db.markNotificationRead(input.id, ctx.user.id);
      return { success: true };
    }),

  /** Mark all notifications as read */
  markAllRead: protectedProcedure.mutation(async ({ ctx }) => {
    await db.markAllNotificationsRead(ctx.user.id);
    return { success: true };
  }),
});
