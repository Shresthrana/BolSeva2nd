import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { geminiPlugin } from './server/gemini.js';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'GEMINI_');
  const apiKey = (process.env.GEMINI_API_KEY || env.GEMINI_API_KEY || '').trim();
  const model = process.env.GEMINI_MODEL || env.GEMINI_MODEL || undefined;
  const host = apiKey && process.env.BOLSEVA_CONTAINER !== '1' ? '127.0.0.1' : '0.0.0.0';
  const allowedHosts = apiKey ? [] : true;
  return {
    plugins: [react(), geminiPlugin({ apiKey, model })],
    server: { host, port: 3000, allowedHosts },
    test: { environment: 'jsdom', include: ['test/**/*.test.{js,jsx}'], testTimeout: 15000 },
    preview: { host, port: 3000, allowedHosts },
  };
});
