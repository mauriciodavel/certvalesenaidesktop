const API_BASE = "https://certvalesenaidesktopapi.vercel.app/api";
let tokenCache: string | null | undefined;

async function token() {
  if (tokenCache !== undefined) return tokenCache;
  tokenCache = window.authStore ? await window.authStore.getToken() : sessionStorage.getItem("certvale-token");
  return tokenCache;
}

export async function setAccessToken(value: string) {
  tokenCache = value;
  if (window.authStore) await window.authStore.setToken(value);
  else sessionStorage.setItem("certvale-token", value);
}

export async function clearAccessToken() {
  tokenCache = null;
  if (window.authStore) await window.authStore.clearToken();
  else sessionStorage.removeItem("certvale-token");
}

export async function apiResponse(path: string, options: RequestInit = {}) {
  const accessToken = await token();
  const response = await fetch(API_BASE + path, {
    ...options,
    headers: {
      ...(options.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      ...options.headers,
    },
  });
  if (response.status === 401) await clearAccessToken();
  return response;
}

export async function api<T>(path: string, options: RequestInit = {}) {
  const response = await apiResponse(path, options);
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.error || "Não foi possível concluir a operação.");
  }
  return (response.status === 204 ? null : await response.json()) as T;
}
