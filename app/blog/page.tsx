import type { Metadata } from "next";
import Link from "next/link";
import { POSTS, formatPostDate } from "@/lib/posts";

export const metadata: Metadata = {
  title: "Blog — TubeIQ",
  description:
    "Guías paso a paso de IA gratis, soluciones técnicas y marketing de afiliados, basadas en los videos de David Ávila911.",
};

export default function BlogPage() {
  const posts = [...POSTS].sort((a, b) => b.date.localeCompare(a.date));
  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <header>
        <h1 className="text-2xl font-bold text-white">Blog</h1>
        <p className="mt-1 text-sm text-slate-400">
          Cada video del canal, convertido en una guía que puedes leer y seguir paso a paso.
        </p>
      </header>
      <ul className="grid gap-6 sm:grid-cols-2">
        {posts.map((post) => (
          <li key={post.slug}>
            <Link
              href={`/blog/${post.slug}`}
              className="group block overflow-hidden rounded-xl border border-slate-800 bg-slate-900/60 transition-colors hover:border-violet-500/60"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`https://i.ytimg.com/vi/${post.videoId}/hqdefault.jpg`}
                alt=""
                className="aspect-video w-full object-cover"
              />
              <div className="space-y-2 p-5">
                <p className="text-xs text-slate-500">
                  {formatPostDate(post.date)} · {post.readingMinutes} min de lectura
                </p>
                <h2 className="font-semibold text-slate-100 group-hover:text-violet-300">
                  {post.title}
                </h2>
                <p className="line-clamp-3 text-sm text-slate-400">{post.description}</p>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
