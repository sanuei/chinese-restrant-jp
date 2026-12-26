"use client";

const STORAGE_KEY = "gachi-admin-secret";

export function getAdminSecret(): string {
  return window.localStorage.getItem(STORAGE_KEY) || "";
}

export function setAdminSecret(secret: string) {
  if (secret) window.localStorage.setItem(STORAGE_KEY, secret);
  else window.localStorage.removeItem(STORAGE_KEY);
}

/** 调用后台 API，自动带上管理密钥 */
export function adminFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${getAdminSecret()}`);
  return fetch(path, { ...init, headers });
}
