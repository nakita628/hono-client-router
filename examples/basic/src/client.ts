import { createClient } from 'hono-client-router/client'

// The route is the path of the URL (/posts/1).
// The server must answer every path with index.html (vite dev and vite preview do).
createClient()
