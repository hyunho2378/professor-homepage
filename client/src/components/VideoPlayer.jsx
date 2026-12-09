import { fileUrl } from '../lib/api.js';

export const isVideo = (f) => /^video\//.test(f.mime || '');

// 드라이브에 있는 영상은 드라이브 재생기로, 서버 폴더(시험용) 영상은 브라우저 재생기로 보여 준다
export default function VideoPlayer({ f }) {
  return (
    <figure className="video-frame">
      {f.drive_id
        ? <iframe title={f.name} src={`https://drive.google.com/file/d/${encodeURIComponent(f.drive_id)}/preview`} allow="autoplay; fullscreen" allowFullScreen loading="lazy" />
        : <video controls preload="metadata" src={fileUrl(f.id)} />}
      <figcaption className="t-small muted">{f.name}</figcaption>
    </figure>
  );
}
