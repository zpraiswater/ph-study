import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { ModeHeading } from '../components/ModeHeading'
import { Picture } from '../components/Picture'
import { useOpenSet } from '../components/SetLoader'
import { faceLabel } from '../lib/faces'
import { captionLength, formatTime, isBest, layTiles, pickPairs, readBest, type Best, type Tile } from '../lib/match'
import { count } from '../lib/text'
import { loadStudyData, saveStudyData } from '../studyData'

export function Match() {
  const { set, cards, base } = useOpenSet()
  const [best, setBest] = useState<Best | null>(() => readBest(loadStudyData('match', set.id)))
  const [game, setGame] = useState<{ tiles: Tile[]; key: number }>()
  const [finished, setFinished] = useState<Best & { record: boolean }>()
  const heading = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    if (finished) heading.current?.focus()
  }, [finished])

  function start() {
    setFinished(undefined)
    setGame({ tiles: layTiles(pickPairs(cards)), key: (game?.key ?? 0) + 1 })
  }

  function finish(result: Best) {
    const record = isBest(best, result)
    if (record) {
      setBest(result)
      saveStudyData('match', set.id, result)
    }
    setFinished({ ...result, record })
  }

  if (game && !finished) {
    return (
      <>
        <ModeHeading mode="Match" />
        <Board key={game.key} tiles={game.tiles} onFinish={finish} />
      </>
    )
  }

  const bestLine = best && (
    <p>
      Best time: {formatTime(best.ms)} for {count(best.pairs, 'pair')}.
    </p>
  )
  return (
    <>
      <ModeHeading mode="Match" />
      {cards.length === 0 ? (
        <p>This set has no complete cards to study.</p>
      ) : finished ? (
        <>
          <h2 ref={heading} tabIndex={-1}>
            Finished in {formatTime(finished.ms)}
          </h2>
          {finished.record ? <p>This is your best time.</p> : bestLine}
        </>
      ) : (
        <>
          <p>Pick a term, then its definition. The timer starts when you do.</p>
          {bestLine}
        </>
      )}
      <div className="actions">
        {cards.length > 0 && (
          <button className="button main" onClick={start}>
            {finished ? 'Play again' : 'Start'}
          </button>
        )}
        {finished && <Link to={base}>Back to the set</Link>}
      </div>
    </>
  )
}

function Board({ tiles, onFinish }: { tiles: Tile[]; onFinish: (result: Best) => void }) {
  const [picked, setPicked] = useState<Tile>()
  const [wrong, setWrong] = useState<string[]>([])
  const [gone, setGone] = useState<ReadonlySet<string>>(new Set())
  const [message, setMessage] = useState('')
  const [now, setNow] = useState(0)
  const [startedAt] = useState(() => performance.now())
  const buttons = useRef(new Map<string, HTMLButtonElement>())

  useEffect(() => {
    buttons.current.get(tiles[0].id)?.focus({ preventScroll: true })
    const timer = setInterval(() => setNow(performance.now() - startedAt), 200)
    return () => clearInterval(timer)
  }, [tiles, startedAt])

  useEffect(() => {
    if (wrong.length === 0) return
    const timer = setTimeout(() => setWrong([]), 900)
    return () => clearTimeout(timer)
  }, [wrong])

  function pick(tile: Tile) {
    setWrong([])
    if (picked?.id === tile.id) {
      setPicked(undefined)
      setMessage('')
    } else if (!picked || picked.side === tile.side) {
      setPicked(tile)
      setMessage('')
    } else if (picked.cardId === tile.cardId) {
      const next = new Set(gone).add(tile.cardId)
      setGone(next)
      setPicked(undefined)
      const left = tiles.length / 2 - next.size
      setMessage(`Match. ${count(left, 'pair')} left.`)
      if (left === 0) onFinish({ pairs: tiles.length / 2, ms: performance.now() - startedAt })
      else {
        // The picked tile is about to disappear, so move on to the next one still here.
        const at = tiles.indexOf(tile)
        const following = [...tiles.slice(at), ...tiles.slice(0, at)].find((t) => !next.has(t.cardId))
        if (following) buttons.current.get(following.id)?.focus({ preventScroll: true })
      }
    } else {
      setWrong([picked.id, tile.id])
      setPicked(undefined)
      setMessage('Not a match. Try again.')
    }
  }

  return (
    <>
      <div className="match-top">
        <p role="status">{message || 'Pick a term, then its definition.'}</p>
        <p className="timer" role="timer" aria-live="off">
          {formatTime(now).slice(0, -2)}
        </p>
      </div>
      <div className="tiles">
        {tiles.map((tile) => {
          const state = picked?.id === tile.id ? 'picked' : wrong.includes(tile.id) ? 'wrong' : ''
          const { text, image } = tile.face
          const roomForText = !image || text.length <= captionLength
          const size = text.length > 100 ? 'tiny' : text.length > 45 ? 'small' : ''
          return (
            <button
              key={tile.id}
              ref={(el) => {
                if (el) buttons.current.set(tile.id, el)
                else buttons.current.delete(tile.id)
              }}
              className={`tile ${tile.side} ${state} ${roomForText ? size : ''} ${image ? 'pictured' : ''} ${gone.has(tile.cardId) ? 'gone' : ''}`}
              aria-pressed={picked?.id === tile.id}
              aria-label={image && faceLabel(tile.face)}
              title={size === 'tiny' || !roomForText ? text : undefined}
              onClick={() => pick(tile)}
            >
              {image && <Picture image={image} size="choice" />}
              {text && roomForText && <span dir="auto">{text}</span>}
            </button>
          )
        })}
      </div>
    </>
  )
}
