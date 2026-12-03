import { useCallback, useEffect, useRef, useState } from 'react';
import { Box, Card, Fab, Stack, Typography } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import FavoriteIcon from '@mui/icons-material/Favorite';

const SWIPE_DISTANCE = 100; // tyle pikseli w bok wystarczy, żeby karta odleciała
const FLY_MS = 220;

/**
 * Karta w stylu „Tindera”: przeciągnij w prawo = onLike, w lewo = onNope.
 * Działa palcem i myszą (Pointer Events), przyciskami ✕/♥ oraz strzałkami ←/→ na klawiaturze.
 * cardKey – zmiana klucza oznacza nową kartę (resetuje pozycję).
 */
export default function SwipeDeck({
  cardKey, children, onLike, onNope, likeLabel = 'Biorę', nopeLabel = 'Dalej', disabled = false, middle = null,
}) {
  const [drag, setDrag] = useState({ dx: 0, dy: 0, active: false });
  const [leaving, setLeaving] = useState(null); // 'left' | 'right' | null
  const start = useRef(null);

  useEffect(() => {
    setDrag({ dx: 0, dy: 0, active: false });
    setLeaving(null);
  }, [cardKey]);

  const fly = useCallback((dir) => {
    if (leaving || disabled) return;
    setLeaving(dir);
    setTimeout(() => (dir === 'right' ? onLike() : onNope()), FLY_MS);
  }, [leaving, disabled, onLike, onNope]);

  // Strzałki na klawiaturze (wygodne na komputerze), ale nie podczas pisania w polu tekstowym.
  useEffect(() => {
    const onKey = (e) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
      if (e.key === 'ArrowRight') fly('right');
      if (e.key === 'ArrowLeft') fly('left');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [fly]);

  const onPointerDown = (e) => {
    if (disabled || leaving) return;
    start.current = { x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrag({ dx: 0, dy: 0, active: true });
  };
  const onPointerMove = (e) => {
    if (!start.current) return;
    setDrag({ dx: e.clientX - start.current.x, dy: e.clientY - start.current.y, active: true });
  };
  const onPointerUp = () => {
    if (!start.current) return;
    start.current = null;
    if (drag.dx > SWIPE_DISTANCE) fly('right');
    else if (drag.dx < -SWIPE_DISTANCE) fly('left');
    else setDrag({ dx: 0, dy: 0, active: false });
  };

  const dx = leaving ? (leaving === 'right' ? 700 : -700) : drag.dx;
  const dy = leaving ? drag.dy : drag.dy * 0.15;
  const likeOpacity = Math.max(0, Math.min(1, dx / SWIPE_DISTANCE));
  const nopeOpacity = Math.max(0, Math.min(1, -dx / SWIPE_DISTANCE));

  return (
    <Box>
      <Box sx={{ position: 'relative', overflow: 'visible' }}>
        <Card
          variant="elevation"
          elevation={4}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          style={{
            transform: `translate(${dx}px, ${dy}px) rotate(${dx / 18}deg)`,
            transition: drag.active && !leaving ? 'none' : `transform ${FLY_MS}ms ease-out, opacity ${FLY_MS}ms`,
            opacity: leaving ? 0 : 1,
          }}
          sx={{
            position: 'relative', minHeight: 300, borderRadius: 4, userSelect: 'none',
            touchAction: 'pan-y', // przewijanie strony w pionie dalej działa
            cursor: disabled ? 'default' : drag.active ? 'grabbing' : 'grab',
          }}
        >
          <Stamp text={likeLabel} color="success.main" side="left" opacity={likeOpacity} />
          <Stamp text={nopeLabel} color="error.main" side="right" opacity={nopeOpacity} />
          {children}
        </Card>
      </Box>

      <Stack direction="row" spacing={3} sx={{ justifyContent: 'center', alignItems: 'center', mt: 2.5 }}>
        <Stack sx={{ alignItems: 'center' }}>
          <Fab onClick={() => fly('left')} disabled={disabled} aria-label={nopeLabel} sx={{ bgcolor: 'background.paper', color: 'error.main' }}>
            <CloseIcon fontSize="large" />
          </Fab>
          <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5 }}>{nopeLabel}</Typography>
        </Stack>
        {middle}
        <Stack sx={{ alignItems: 'center' }}>
          <Fab
            onClick={() => fly('right')}
            disabled={disabled}
            aria-label={likeLabel}
            sx={{ bgcolor: 'success.main', color: '#fff', '&:hover': { bgcolor: 'success.dark' } }}
          >
            <FavoriteIcon fontSize="large" />
          </Fab>
          <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5 }}>{likeLabel}</Typography>
        </Stack>
      </Stack>
    </Box>
  );
}

/** Napis „BIORĘ” / „DALEJ” pojawiający się podczas przeciągania. */
function Stamp({ text, color, side, opacity }) {
  return (
    <Box
      sx={{
        position: 'absolute', top: 20, [side]: 16, zIndex: 2, px: 1.5, py: 0.5,
        border: 3, borderColor: color, color, borderRadius: 2, fontWeight: 800, fontSize: 22,
        textTransform: 'uppercase', transform: `rotate(${side === 'left' ? -12 : 12}deg)`,
        opacity, pointerEvents: 'none', bgcolor: 'rgba(255,255,255,0.85)',
      }}
    >
      {text}
    </Box>
  );
}
