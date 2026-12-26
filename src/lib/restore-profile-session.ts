/** A refused restore is a resolved SDK response. Only commit a confirmed switch. */
export async function restoreProfileSession(
  pending: Promise<{ data: { session: { user: { id: string } } | null }; error: Error | null }>,
  expectedUserId: string | null,
): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const { data, error } = await Promise.race([
      pending,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Supabase session restore timed out')), 10_000);
      }),
    ]);
    if (error) throw error;
    if (!data.session || (expectedUserId && data.session.user.id !== expectedUserId)) {
      throw new Error('Saved profile session was not restored');
    }
  } finally {
    clearTimeout(timer);
  }
}
