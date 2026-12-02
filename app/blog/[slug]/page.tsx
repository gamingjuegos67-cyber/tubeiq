import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { POSTS, getPost, formatPostDate, type Block } from "@/lib/posts";

export function generateStaticParams() {
  return POSTS.map((post) => ({ slug: post.slug }));
}

export const dynamicParams = false;

export async function generateMetadata(
  props: PageProps<"/blog/[slug]">,
): Promise<Metadata> {
  const { slug } = await props.params;
  const post = getPost(slug);
  if (!post) return {};
  const image = `https://i.ytimg.com/vi/${post.videoId}/maxresdefault.jpg`;
  return {
    title: `${post.title} — TubeIQ`,
    description: post.description,
    keywords: post.tags,
    openGraph: {
      type: "article",
      title: post.title,
      description: post.description,
      publishedTime: post.date,
      images: [image],
    },
  };
}

function VideoEmbed({ id, title, vertical }: { id: string; title: string; vertical?: boolean }) {
  return (
    <div
      className={`overflow-hidden rounded-xl border border-slate-800 bg-black ${
        vertical ? "mx-auto aspect-[9/16] max-w-xs" : "aspect-video"
      }`}
    >
      <iframe
        src={`https://www.youtube-nocookie.com/embed/${id}`}
        title={title}
        loading="lazy"
        allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
        allowFullScreen
        className="h-full w-full"
      />
    </div>
  );
}

function renderBlock(block: Block, i: number) {
  switch (block.type) {
    case "p":
      return <p key={i}>{block.text}</p>;
    case "h2":
      return (
        <h2 key={i} className="pt-4 text-xl font-bold text-white">
          {block.text}
        </h2>
      );
    case "h3":
      return (
        <h3 key={i} className="pt-2 text-lg font-semibold text-slate-100">
          {block.text}
        </h3>
      );
    case "ul":
      return (
        <ul key={i} className="list-disc space-y-2 pl-6 marker:text-violet-400">
          {block.items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      );
    case "ol":
      return (
        <ol key={i} className="list-decimal space-y-2 pl-6 marker:text-violet-400">
          {block.items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ol>
      );
    case "tip":
      return (
        <aside key={i} className="rounded-xl border border-violet-500/30 bg-violet-600/10 p-5">
          <p className="font-semibold text-violet-300">💡 {block.title}</p>
          <p className="mt-1">{block.text}</p>
        </aside>
      );
    case "code":
      return (
        <pre
          key={i}
          className="overflow-x-auto rounded-lg border border-slate-800 bg-slate-950 p-4 text-sm text-emerald-300"
        >
          <code>{block.text}</code>
        </pre>
      );
    case "video":
      return <VideoEmbed key={i} id={block.id} title={block.title} vertical={block.vertical} />;
  }
}

export default async function BlogPostPage(props: PageProps<"/blog/[slug]">) {
  const { slug } = await props.params;
  const post = getPost(slug);
  if (!post) notFound();

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BlogPosting",
        headline: post.title,
        description: post.description,
        datePublished: post.date,
        image: `https://i.ytimg.com/vi/${post.videoId}/maxresdefault.jpg`,
        author: { "@type": "Person", name: "David Ávila911" },
        keywords: post.tags.join(", "),
      },
      ...(post.faq
        ? [
            {
              "@type": "FAQPage",
              mainEntity: post.faq.map((f) => ({
                "@type": "Question",
                name: f.q,
                acceptedAnswer: { "@type": "Answer", text: f.a },
              })),
            },
          ]
        : []),
    ],
  };

  return (
    <article className="mx-auto max-w-3xl space-y-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
      <Link href="/blog" className="text-sm text-slate-400 hover:text-violet-300">
        ← Volver al blog
      </Link>
      <header className="space-y-3">
        <div className="flex flex-wrap gap-2">
          {post.tags.map((tag) => (
            <span
              key={tag}
              className="rounded-full bg-violet-600/20 px-3 py-1 text-xs font-medium text-violet-300"
            >
              {tag}
            </span>
          ))}
        </div>
        <h1 className="text-3xl font-bold leading-tight text-white">{post.title}</h1>
        <p className="text-sm text-slate-500">
          David Ávila911 · {formatPostDate(post.date)} · {post.readingMinutes} min de lectura
        </p>
      </header>

      <div className="space-y-5 leading-relaxed text-slate-300">{post.body.map(renderBlock)}</div>

      {post.faq && (
        <section className="space-y-4 border-t border-slate-800 pt-8">
          <h2 className="text-xl font-bold text-white">Preguntas frecuentes</h2>
          {post.faq.map((f) => (
            <details
              key={f.q}
              className="rounded-lg border border-slate-800 bg-slate-900/60 p-4 text-slate-300"
            >
              <summary className="cursor-pointer font-medium text-slate-100">{f.q}</summary>
              <p className="mt-2">{f.a}</p>
            </details>
          ))}
        </section>
      )}

      <a
        href={`https://www.youtube.com/watch?v=${post.videoId}`}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-block rounded-lg bg-violet-600 px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-violet-500"
      >
        ▶ Ver el video completo en YouTube
      </a>
    </article>
  );
}
