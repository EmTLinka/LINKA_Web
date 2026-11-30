import { useEffect, useState } from 'react'

import { signedPhotoUrls, type MemoryPhotoRow } from '@/features/memories/api'
import PhotoViewer from '@/features/memories/PhotoViewer'
import { useMessages } from '@/lib/i18n/useMessages'

/** One memory's photographs full screen, one after another. Full size is signed when opened. */
export default function MemoryGallery({ photos, index, alt, onIndex, onClose }: { photos: readonly MemoryPhotoRow[]; index: number; alt: string; onIndex: (i: number) => void; onClose: () => void }) {
  const copy = useMessages()
  const [urls, setUrls] = useState<Record<string, string>>({})
  const paths = photos.map((p) => p.storage_path).join('|')
  useEffect(() => {
    let active = true
    signedPhotoUrls(paths.split('|')).then((next) => active && setUrls(next), () => {})
    return () => {
      active = false
    }
  }, [paths])

  const photo = photos[index]
  if (!photo || !urls[photo.storage_path]) return null
  return (
    <PhotoViewer
      src={urls[photo.storage_path]}
      alt={alt}
      width={photo.width}
      height={photo.height}
      onClose={onClose}
      nav={{
        index,
        count: photos.length,
        label: copy.place.photoOf(index + 1, photos.length),
        onPrev: () => onIndex(Math.max(0, index - 1)),
        onNext: () => onIndex(Math.min(photos.length - 1, index + 1)),
      }}
    />
  )
}
