import { useCallback, useEffect, useRef, useState, type PointerEvent, type MutableRefObject } from 'react';
import { Eraser } from 'lucide-react';
import type { CallRoom, Line } from './call';

const COLOURS = [['#101828', 'Black'], ['#1a56db', 'Blue'], ['#c81e1e', 'Red'], ['#057a55', 'Green'], ['#ffffff', 'Eraser']];
const ERASER = 4;
const WIDTH = 1600;
const HEIGHT = 1000;

export type Board = { lines: (lines: Line[]) => void; clear: () => void };

export function Whiteboard({ room, board }: { room: CallRoom; board: MutableRefObject<Board | null> }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const last = useRef<[number, number] | null>(null);
  const [colour, setColour] = useState(0);

  const paint = useCallback((lines: Line[]) => {
    const g = canvas.current?.getContext('2d');
    if (!g) return;
    g.lineCap = 'round';
    for (const [, x0, y0, x1, y1, c] of lines) {
      g.strokeStyle = COLOURS[c]?.[0] ?? COLOURS[0][0];
      g.lineWidth = c === ERASER ? 40 : 5;
      g.beginPath();
      g.moveTo(x0 * WIDTH, y0 * HEIGHT);
      g.lineTo(x1 * WIDTH, y1 * HEIGHT);
      g.stroke();
    }
  }, []);
  useEffect(() => {
    const clear = () => canvas.current?.getContext('2d')?.clearRect(0, 0, WIDTH, HEIGHT);
    board.current = { lines: paint, clear };
    clear();
    paint(room.allLines());
    return () => { board.current = null; };
  }, [board, paint, room]);

  const at = (e: PointerEvent): [number, number] => {
    const box = e.currentTarget.getBoundingClientRect();
    return [(e.clientX - box.left) / box.width, (e.clientY - box.top) / box.height];
  };
  const down = (e: PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = at(e);
    last.current = p;
    room.draw([...p, ...p], colour);
  };
  const move = (e: PointerEvent) => {
    if (!last.current) return;
    const p = at(e);
    room.draw([...last.current, ...p], colour);
    last.current = p;
  };
  const up = () => { last.current = null; };

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {COLOURS.map(([value, name], i) => (
          <button key={name} type="button" aria-label={name} title={name} aria-pressed={colour === i} onClick={() => setColour(i)}
            className={`flex h-10 w-10 items-center justify-center rounded-lg border-2 bg-white ${colour === i ? 'border-brand-600' : 'border-gray-300'}`}>
            {i === ERASER ? <Eraser className="h-5 w-5 text-gray-700" /> : <span className="h-5 w-5 rounded-full" style={{ background: value }} />}
          </button>
        ))}
        <button type="button" className="btn-plain ml-auto" onClick={() => room.clear()}>Clear for everyone</button>
      </div>
      <canvas ref={canvas} width={WIDTH} height={HEIGHT} aria-label="Shared whiteboard" role="img" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        className="aspect-[16/10] w-full cursor-crosshair touch-none rounded-xl bg-white" />
    </div>
  );
}
