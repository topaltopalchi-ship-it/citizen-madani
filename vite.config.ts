import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
export default defineConfig({ base: process.env.GITHUB_ACTIONS === 'true' ? '/citizen-madani/' : '/', plugins:[react()], build:{ rollupOptions:{ input:{ main:'index.html', vendor:'vendor.html' } } } })
