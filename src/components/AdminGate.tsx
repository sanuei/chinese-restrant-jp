"use client";

import { useEffect, useState } from "react";
import AdminNav from "@/components/AdminNav";
import { adminFetch, getAdminSecret, setAdminSecret } from "@/lib/admin-fetch";

type State = "checking" | "locked" | "open";

/** 后台入口：输入 ADMIN_SECRET 后才显示内容。真正的权限检查在 worker/ 的每个接口里 */
export default function AdminGate({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<State>("checking");
  const [secret, setSecret] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    (async () => {
      const ok = getAdminSecret() !== "" && (await adminFetch("/api/admin/restaurants?pageSize=10")).ok;
      if (active) setState(ok ? "open" : "locked");
    })().catch(() => active && setState("locked"));
    return () => {
      active = false;
    };
  }, []);

  async function unlock(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    setAdminSecret(secret.trim());
    try {
      const response = await adminFetch("/api/admin/restaurants?pageSize=10");
      if (response.ok) {
        setState("open");
        return;
      }
      setError(response.status === 401 ? "密钥不对" : `暂时打不开（HTTP ${response.status}）`);
    } catch {
      setError("网络错误，请重试");
    }
    setAdminSecret("");
  }

  function lock() {
    setAdminSecret("");
    setSecret("");
    setState("locked");
  }

  return (
    <div className="min-h-screen bg-gray-100 text-gray-900">
      <header className="bg-gray-900 text-white shadow-lg">
        <div className="max-w-7xl mx-auto px-4">
          <div className="flex items-center h-14 gap-6">
            <span className="font-bold text-vermilion-400 text-lg tracking-wider">ガチ中華ナビ</span>
            <span className="text-gray-400 text-sm border-l border-gray-700 pl-4">Admin Panel</span>
            {state === "open" && <AdminNav onLock={lock} />}
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-8">
        {state === "open" && children}
        {state === "locked" && (
          <form onSubmit={unlock} className="mx-auto mt-16 max-w-md rounded-xl bg-white p-6 shadow-sm">
            <h1 className="text-xl font-bold">管理后台</h1>
            <label className="mt-4 block text-sm text-gray-600">
              管理密钥（ADMIN_SECRET）
              <input
                type="password"
                autoComplete="current-password"
                value={secret}
                onChange={(event) => setSecret(event.target.value)}
                className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900"
              />
            </label>
            {error && <p className="mt-3 text-sm text-red-700">{error}</p>}
            <button type="submit" disabled={!secret.trim()} className="btn-primary mt-4 disabled:opacity-50">
              进入
            </button>
          </form>
        )}
      </main>
    </div>
  );
}
