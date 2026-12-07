// Command Logs (server: /api/xmart/commandlog): every command sent to a tracker with its reply.

export const logsUrl = (deviceId, limit = 50) => `api/xmart/commandlog?deviceId=${deviceId}&limit=${limit}`;

// newest log id before a command is sent; its reply is in a newer log (ids, not clocks: the phone's
// clock can differ from the server's)
export const lastLogId = (logs) => (logs || []).reduce((max, log) => Math.max(max, log.id || 0), 0);

// the reply to the command sent after log `afterId`: the newest newer log that has a response
export const replyFor = (logs, afterId) => (logs || []).find((log) => log.response && log.id > afterId) || null;

export const statusOf = (log) => {
  if (log.response) return { label: 'Success', color: '#16A34A' };
  if (log.status === 'queued') return { label: 'Queued (tracker offline)', color: '#D97706' };
  const age = Date.now() - new Date(log.sendTime).getTime();
  return age > 10 * 60000 ? { label: 'No reply', color: '#DC2626' } : { label: 'Waiting for reply', color: '#2563EB' };
};
