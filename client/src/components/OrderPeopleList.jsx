import { Box, Chip, Divider, Stack, Table, TableBody, TableCell, TableHead, TableRow, Typography } from '@mui/material';
import { useIsMobile } from './common.jsx';

/** „Nie zjem – oddaję”: oddany i czeka / oddany i zaklepany przez kogoś (ta osoba odbiera obiad). */
function GiveawayChip({ giveaway, sx }) {
  if (!giveaway) return null;
  return giveaway.status === 'claimed'
    ? <Chip label={`oddany → ${giveaway.claimedBy}`} size="small" color="success" sx={{ height: 20, ...sx }} />
    : <Chip label="oddaje – do wzięcia" size="small" color="warning" sx={{ height: 20, ...sx }} />;
}

/**
 * Kto co zamówił: tabela na komputerze, lista na telefonie.
 * showRoom – kolumna z pokojem (raport admina); highlightUserId – wyróżnienie „Ty”.
 */
export default function OrderPeopleList({ people, showRoom = false, highlightUserId = null }) {
  const mobile = useIsMobile();

  if (mobile) {
    return (
      <Stack divider={<Divider flexItem />}>
        {people.map((p, i) => {
          const me = p.userId != null && p.userId === highlightUserId;
          return (
            <Box key={p.userId ?? i} sx={{ py: 1.25, px: 0.5, bgcolor: me ? 'action.selected' : undefined, borderRadius: 1 }}>
              <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                <Typography sx={{ fontWeight: me ? 600 : 500 }}>{p.lastName} {p.firstName}</Typography>
                {me && <Chip label="Ty" size="small" color="primary" sx={{ height: 20 }} />}
                {showRoom && p.room && <Chip label={`pok. ${p.room}`} size="small" variant="outlined" sx={{ height: 20 }} />}
                <GiveawayChip giveaway={p.giveaway} />
              </Stack>
              <Typography variant="body2">{p.main ?? <Box component="span" sx={{ color: 'text.disabled' }}>bez dania głównego</Box>}</Typography>
              {p.soup && <Typography variant="body2" color="text.secondary">zupa: {p.soup}</Typography>}
            </Box>
          );
        })}
      </Stack>
    );
  }

  return (
    <Box sx={{ overflowX: 'auto' }}>
      <Table size="small">
        <TableHead>
          <TableRow>
            <TableCell>Nazwisko i imię</TableCell>
            {showRoom && <TableCell>Pokój</TableCell>}
            <TableCell>Danie główne</TableCell>
            <TableCell>Zupa</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {people.map((p, i) => {
            const me = p.userId != null && p.userId === highlightUserId;
            return (
              <TableRow key={p.userId ?? i} hover selected={me}>
                <TableCell sx={{ whiteSpace: 'nowrap', fontWeight: me ? 600 : undefined }}>
                  {p.lastName} {p.firstName}
                  {me && <Chip label="Ty" size="small" color="primary" sx={{ ml: 1, height: 20 }} />}
                  <GiveawayChip giveaway={p.giveaway} sx={{ ml: 1 }} />
                </TableCell>
                {showRoom && <TableCell>{p.room}</TableCell>}
                <TableCell>{p.main ?? '—'}</TableCell>
                <TableCell>{p.soup ?? '—'}</TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </Box>
  );
}
