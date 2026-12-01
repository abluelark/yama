interface YamaRuntimeConfig {
  user?: string;
  pass?: string;
}

declare global {
  interface Window {
    __YAMA_CONFIG__?: YamaRuntimeConfig;
  }
}

export function getSubsonicCredentials(): { user?: string; password?: string } {
  return {
    user: window.__YAMA_CONFIG__?.user || import.meta.env.VITE_SUBSONIC_USER,
    password: window.__YAMA_CONFIG__?.pass || import.meta.env.VITE_SUBSONIC_PASS,
  };
}
