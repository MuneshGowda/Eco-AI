// Ambient Deno types for standard TypeScript / IDE tooling (not loaded by Deno runtime).
declare namespace Deno {
  export interface ServeHandlerInfo {
    remoteAddr: {
      transport: string;
      hostname: string;
      port: number;
    };
  }

  export type ServeHandler = (
    req: Request,
    info: ServeHandlerInfo
  ) => Response | Promise<Response>;

  export interface ServeOptions {
    port?: number;
    hostname?: string;
    signal?: AbortSignal;
    onListen?: (localAddr: { hostname: string; port: number }) => void;
    onError?: (error: unknown) => Response | Promise<Response>;
  }

  export interface HttpServer {
    finished: Promise<void>;
    shutdown(): Promise<void>;
  }

  export function serve(handler: ServeHandler): HttpServer;
  export function serve(options: ServeOptions, handler: ServeHandler): HttpServer;

  export const env: {
    get(key: string): string | undefined;
  };
}
