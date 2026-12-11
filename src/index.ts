import type { Fetcher } from "@cloudflare/workers-types";

export interface Env {
    ASSETS: Fetcher;
  }
  
  export default {
    async fetch(request: Request, env: Env): Promise<Response> {
      const url = new URL(request.url);
  
      // 必要に応じてサーバー側（Worker）で処理したいパスを追加
      if (url.pathname.startsWith("/api/")) {
        return new Response("Not Found", { status: 404 });
      }
  
      // それ以外は dist の静的アセットを返す
      return env.ASSETS.fetch(request);
    },
  };
  