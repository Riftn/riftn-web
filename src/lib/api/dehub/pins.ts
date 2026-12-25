import { apiCall } from './core';
import type { DeHubPin, PaginationMeta } from './types';

// ─── Toggle Pin ───────────────────────────────────────────────────────

export async function togglePin(
  tokenId: number,
): Promise<{ status: boolean; pinned: boolean; message: string }> {
  return apiCall('/api/pin', {
    method: 'POST',
    body: { tokenId },
    requiresAuth: true,
  });
}

// ─── User Pins ────────────────────────────────────────────────────────

export async function getUserPins(
  address: string,
  page: number = 1,
  limit: number = 20,
): Promise<{ status: boolean; result: DeHubPin[]; pagination: PaginationMeta }> {
  return apiCall('/api/pins', {
    params: { address, page, limit },
  });
}

// ─── Pin Count ────────────────────────────────────────────────────────

// ─── Who Pinned ───────────────────────────────────────────────────────

