'use client';
import { useMemo } from 'react';
import { generateQrMatrix } from '@/lib/qr';

export default function QrCodeSvg({ value, size = 220 }) {
  const matrix = useMemo(() => generateQrMatrix(value || ''), [value]);
  const n = matrix.length;
  const pad = 2;
  const total = n + pad * 2;

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${total} ${total}`}
      shapeRendering="crispEdges"
      style={{
        background: '#ffffff',
        borderRadius: 14,
        border: '1px solid #e8e6f7',
        display: 'block',
      }}
      role="img"
      aria-label="UPI Payment QR Code"
    >
      <rect width={total} height={total} fill="#ffffff" />
      {matrix.map((row, r) =>
        row.map((dark, c) =>
          dark ? (
            <rect
              key={`${r}-${c}`}
              x={c + pad}
              y={r + pad}
              width={1}
              height={1}
              fill="#15132b"
            />
          ) : null
        )
      )}
    </svg>
  );
}
