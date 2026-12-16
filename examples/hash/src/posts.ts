import * as v from 'valibot'

const PostSchema = v.object({ id: v.string(), title: v.string(), body: v.string() })

export type Post = v.InferOutput<typeof PostSchema>

// Reads public/posts.json. `base` is relative, so the URL is relative to the page.
export async function fetchPosts(signal: AbortSignal): Promise<Post[]> {
  const res = await fetch(`${import.meta.env.BASE_URL}posts.json`, { signal })
  if (!res.ok) throw new Error(`posts.json: ${res.status}`)
  // What the server sent is validated too: a response of another shape is an error, not a blank page.
  return v.parse(v.array(PostSchema), await res.json())
}
