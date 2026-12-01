var _a;
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig({
    plugins: [react()],
    server: {
        port: 5173,
        strictPort: true,
        proxy: { '/api': { target: (_a = process.env.API_PROXY_TARGET) !== null && _a !== void 0 ? _a : 'http://127.0.0.1:3333', changeOrigin: true } },
        host: '127.0.0.1',
    },
});
