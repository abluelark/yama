/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUBSONIC_URL: string;
  readonly VITE_SUBSONIC_USER: string;
  readonly VITE_SUBSONIC_PASS: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
