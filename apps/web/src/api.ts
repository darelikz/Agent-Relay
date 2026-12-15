export async function fetchJSON<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...init?.headers,
    },
  });
  if (!response.ok) {
    let errorCode = `${response.status}`;
    try {
      const body = (await response.json()) as { error?: string };
      if (body.error) errorCode = body.error;
    } catch {
      // Keep the status code when the server does not return JSON.
    }
    throw new Error(errorCode);
  }
  return (await response.json()) as T;
}

export function postJSON<T>(url: string, body: unknown): Promise<T> {
  return fetchJSON<T>(url, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}
