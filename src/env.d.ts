type D1Value = string | number | boolean | null | ArrayBuffer | ArrayBufferView;

interface D1Result<T = unknown> {
  results?: T[];
  success: boolean;
  meta: Record<string, unknown>;
  error?: string;
}

interface D1PreparedStatement {
  bind(...values: D1Value[]): D1PreparedStatement;
  all<T = unknown>(): Promise<D1Result<T>>;
  first<T = unknown>(columnName?: string): Promise<T | null>;
  run<T = unknown>(): Promise<D1Result<T>>;
}

interface D1Database {
  prepare(query: string): D1PreparedStatement;
  batch<T = unknown>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]>;
}

interface R2Object {
  body: ReadableStream;
  httpMetadata?: { contentType?: string };
  size: number;
}

interface R2Bucket {
  get(key: string): Promise<R2Object | null>;
  put(
    key: string,
    value: ArrayBuffer | ArrayBufferView | ReadableStream | string,
    options?: { httpMetadata?: { contentType?: string } }
  ): Promise<unknown>;
  list(options?: { prefix?: string; cursor?: string; limit?: number }): Promise<{
    objects: { key: string }[];
    truncated: boolean;
    cursor?: string;
  }>;
}

interface WorkerEnv {
  DB: D1Database;
  IMAGES: R2Bucket;
}

declare global {
  /** worker/ 的绑定，见 wrangler.toml */
  type GachiWorkerEnv = WorkerEnv;

  namespace NodeJS {
    interface ProcessEnv {
      // API Keys
      GOOGLE_MAPS_API_KEY: string;
      DEEPSEEK_API_KEY: string;
      DEEPSEEK_API_BASE?: string;
      DEEPSEEK_MODEL?: string;
      
      // Admin
      ADMIN_SECRET: string; // 用于保护 /api/admin/* 路由
    }
  }
}

export {};
