import type { VideoInfo } from "@/lib/types";
import { formatDate, formatNumber } from "@/lib/format";

export default function VideoTable({ videos }: { videos: VideoInfo[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-slate-800 text-left text-xs uppercase tracking-wide text-slate-500">
            <th className="py-2 pr-4 font-medium">Vídeo</th>
            <th className="py-2 pr-4 font-medium">Vistas</th>
            <th className="py-2 pr-4 font-medium">Likes</th>
            <th className="py-2 pr-4 font-medium">Comentarios</th>
            <th className="py-2 font-medium">Publicado</th>
          </tr>
        </thead>
        <tbody>
          {videos.map((v) => (
            <tr key={v.id} className="border-b border-slate-800/60 last:border-0">
              <td className="max-w-md py-3 pr-4">
                <div className="flex items-center gap-3">
                  {v.thumbnail ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={v.thumbnail}
                      alt=""
                      className="h-10 w-[71px] shrink-0 rounded object-cover"
                    />
                  ) : (
                    <span className="grid h-10 w-[71px] shrink-0 place-items-center rounded bg-slate-800 text-lg" aria-hidden>
                      ▶️
                    </span>
                  )}
                  <span className="truncate text-slate-200">{v.title}</span>
                </div>
              </td>
              <td className="py-3 pr-4 text-slate-300">{formatNumber(v.views)}</td>
              <td className="py-3 pr-4 text-slate-400">{formatNumber(v.likes)}</td>
              <td className="py-3 pr-4 text-slate-400">{formatNumber(v.comments)}</td>
              <td className="py-3 text-slate-400">{formatDate(v.publishedAt)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
