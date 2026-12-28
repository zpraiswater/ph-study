import { useMemo } from 'react'
import qrcode from 'qrcode-generator'

const quietZone = 4

export function QrCode({ text }: { text: string }) {
  const { size, path } = useMemo(() => {
    const qr = qrcode(0, 'L')
    qr.addData(text, 'Byte')
    qr.make()
    const modules = qr.getModuleCount()
    let squares = ''
    for (let row = 0; row < modules; row++)
      for (let col = 0; col < modules; col++)
        if (qr.isDark(row, col)) squares += `M${col + quietZone} ${row + quietZone}h1v1h-1z`
    return { size: modules + 2 * quietZone, path: squares }
  }, [text])

  // At least 4 pixels for each square, so phone cameras can read it from a projector.
  return (
    <svg
      className="qr"
      role="img"
      aria-label="QR code that opens this set"
      viewBox={`0 0 ${size} ${size}`}
      width={Math.max(size * 4, 280)}
      shapeRendering="crispEdges"
    >
      <rect width={size} height={size} fill="#fff" />
      <path d={path} fill="#000" />
    </svg>
  )
}
