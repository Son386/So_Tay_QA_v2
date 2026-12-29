import React, { useEffect, useRef, useState } from 'react';
import { Undo2, Trash2, Check, X, Circle, Pen } from 'lucide-react';

interface PhotoAnnotatorProps {
  imageUrl: string;
  onSave: (annotatedDataUrl: string) => void;
  onClose: () => void;
}

type Tool = 'pen' | 'circle';

export const PhotoAnnotator: React.FC<PhotoAnnotatorProps> = ({
  imageUrl,
  onSave,
  onClose,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const bgImgRef = useRef<HTMLImageElement | null>(null);
  const [tool, setTool] = useState<Tool>('circle');
  const [color, setColor] = useState<string>('#ef4444');
  const [drawing, setDrawing] = useState(false);
  const [startPt, setStartPt] = useState<{ x: number; y: number } | null>(null);
  const [snapshots, setSnapshots] = useState<ImageData[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      bgImgRef.current = img;
      const canvas = canvasRef.current;
      if (!canvas) return;
      const maxW = Math.min(img.width, 1024);
      const scale = maxW / img.width;
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      setSnapshots([ctx.getImageData(0, 0, canvas.width, canvas.height)]);
      setReady(true);
    };
    img.src = imageUrl;
  }, [imageUrl]);

  const getCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handleDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!ready) return;
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    canvas.setPointerCapture(e.pointerId);
    const pt = getCoords(e);
    setDrawing(true);
    setStartPt(pt);

    const lineWidth = Math.max(4, Math.round(canvas.width / 130));
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (tool === 'pen') {
      ctx.beginPath();
      ctx.moveTo(pt.x, pt.y);
    }
  };

  const handleMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawing || !startPt) return;
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const pt = getCoords(e);

    if (tool === 'pen') {
      ctx.lineTo(pt.x, pt.y);
      ctx.stroke();
    } else if (tool === 'circle' && snapshots.length > 0) {
      ctx.putImageData(snapshots[snapshots.length - 1], 0, 0);
      const rx = Math.abs(pt.x - startPt.x) / 2;
      const ry = Math.abs(pt.y - startPt.y) / 2;
      const cx = (pt.x + startPt.x) / 2;
      const cy = (pt.y + startPt.y) / 2;
      ctx.beginPath();
      ctx.ellipse(cx, cy, Math.max(rx, 8), Math.max(ry, 8), 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  };

  const handleUp = () => {
    if (!drawing) return;
    setDrawing(false);
    setStartPt(null);
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    setSnapshots((prev) => [...prev.slice(-12), ctx.getImageData(0, 0, canvas.width, canvas.height)]);
  };

  const handleUndo = () => {
    if (snapshots.length <= 1) return;
    const next = snapshots.slice(0, -1);
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.putImageData(next[next.length - 1], 0, 0);
    setSnapshots(next);
  };

  const handleClear = () => {
    const img = bgImgRef.current;
    const canvas = canvasRef.current;
    if (!img || !canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    setSnapshots([ctx.getImageData(0, 0, canvas.width, canvas.height)]);
  };

  const handleConfirm = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    onSave(canvas.toDataURL('image/jpeg', 0.78));
  };

  return (
    <div className="fixed inset-0 z-[70] flex flex-col bg-slate-950/95 text-white">
      <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800">
        <div className="text-sm font-semibold">Khoanh đỏ đánh dấu vị trí lỗi</div>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center justify-center min-w-[40px] min-h-[40px] rounded-lg hover:bg-slate-800"
          aria-label="Đóng"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="flex-1 flex items-center justify-center overflow-auto p-3">
        <canvas
          ref={canvasRef}
          onPointerDown={handleDown}
          onPointerMove={handleMove}
          onPointerUp={handleUp}
          onPointerCancel={handleUp}
          className="max-w-full max-h-[68vh] touch-none rounded-lg border border-slate-700 bg-black cursor-crosshair"
        />
      </div>

      <div className="px-4 py-3 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-950">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTool('circle')}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg transition-colors ${
              tool === 'circle' ? 'bg-white text-slate-900' : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
            }`}
          >
            <Circle className="w-4 h-4" /> Vòng tròn
          </button>
          <button
            type="button"
            onClick={() => setTool('pen')}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg transition-colors ${
              tool === 'pen' ? 'bg-white text-slate-900' : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
            }`}
          >
            <Pen className="w-4 h-4" /> Vẽ tay
          </button>
          <button
            type="button"
            onClick={() => setColor('#ef4444')}
            aria-label="Màu đỏ"
            className={`w-8 h-8 rounded-full bg-red-500 border-2 ${
              color === '#ef4444' ? 'border-white scale-110' : 'border-transparent'
            }`}
          />
          <button
            type="button"
            onClick={() => setColor('#facc15')}
            aria-label="Màu vàng"
            className={`w-8 h-8 rounded-full bg-yellow-400 border-2 ${
              color === '#facc15' ? 'border-white scale-110' : 'border-transparent'
            }`}
          />
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleUndo}
            disabled={snapshots.length <= 1}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-slate-800 text-slate-200 hover:bg-slate-700 disabled:opacity-40"
          >
            <Undo2 className="w-4 h-4" /> Hoàn tác
          </button>
          <button
            type="button"
            onClick={handleClear}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-slate-800 text-slate-200 hover:bg-slate-700"
          >
            <Trash2 className="w-4 h-4" /> Xóa nét
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-500"
          >
            <Check className="w-4 h-4" /> Lưu ảnh
          </button>
        </div>
      </div>
    </div>
  );
};
