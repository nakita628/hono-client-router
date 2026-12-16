import { createClient } from 'hono-client-router/client'

// hash: true keeps the route in the hash of the URL (/#/posts/1).
// The server only ever serves index.html, so the build can be put on GitHub Pages as it is.
createClient({ hash: true })
