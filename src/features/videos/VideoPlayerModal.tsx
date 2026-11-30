import { Modal } from '@/components/ui';
import { EMBED_IFRAME_PROPS, videoEmbedUrl } from './videoCatalog';

export function VideoPlayerModal({
  open,
  onClose,
  title,
  youtubeId,
  start = 0,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  youtubeId: string;
  start?: number;
}) {
  return (
    <Modal open={open} onClose={onClose} title={title} placement="wide">
      <div className="mx-auto aspect-video w-full max-w-[calc((85dvh-5rem)*16/9)] bg-bg">
        <iframe
          src={videoEmbedUrl(youtubeId, start)}
          aria-label={title}
          {...EMBED_IFRAME_PROPS}
          className="block size-full"
        />
      </div>
    </Modal>
  );
}
