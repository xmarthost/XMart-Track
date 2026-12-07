// Command Logs (server: /api/xmart/commandlog): every command sent to a tracker with its reply.

export const logsUrl = (deviceId, limit = 50) => `api/xmart/commandlog?deviceId=${deviceId}&limit=${limit}`;

// the reply to the command sent at `since` (ms): the newest log from then on that has a response
export const replyFor = (logs, since) =>
  (logs || []).find((log) => log.response && new Date(log.sendTime).getTime() >= since) || null;

export const statusOf = (log) => {
  if (log.response) return { label: 'Success', color: '#16A34A' };
  if (log.status === 'queued') return { label: 'Queued (tracker offline)', color: '#D97706' };
  const age = Date.now() - new Date(log.sendTime).getTime();
  return age > 10 * 60000 ? { label: 'No reply', color: '#DC2626' } : { label: 'Waiting for reply', color: '#2563EB' };
};
