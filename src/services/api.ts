const baseUrl = (import.meta.env.VITE_API_URL ?? '/api').replace(/\/$/, '');
export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${baseUrl}${path}`, { ...options, credentials: 'include', headers: { ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...options.headers } });
  } catch { throw new Error('Não foi possível conectar à API. Verifique se o servidor está em execução.'); }
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    if (response.status === 401 && !path.startsWith('/auth/')) window.dispatchEvent(new Event('agenda-session-expired'));
    throw new Error(data?.message ?? 'Não foi possível concluir a operação.');
  }
  return response.status === 204 ? undefined as T : await response.json() as T;
}
export const errorMessage = (error: unknown) => error instanceof Error ? error.message : 'Não foi possível concluir a operação.';
