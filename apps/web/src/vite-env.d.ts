/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL?: string;
  readonly VITE_FULL_MOMENT_PRICE_MINOR?: string;
  readonly VITE_FULL_MOMENT_CURRENCY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
