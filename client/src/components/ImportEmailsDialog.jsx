import { useState } from 'react';
import {
  Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, Radio, RadioGroup,
  Stack, Typography,
} from '@mui/material';
import UploadFileIcon from '@mui/icons-material/UploadFile';
import { api } from '../api.js';
import { useNotify } from '../notify.jsx';
import { useIsMobile } from './common.jsx';

/** Odczyt pliku tekstowego: UTF-8 (z BOM lub bez) albo „Unicode” z Notatnika (UTF-16). */
async function readTextFile(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes);
  return new TextDecoder('utf-8').decode(bytes);
}

/**
 * Import listy dozwolonych e-maili z pliku .txt: wybór pliku → podgląd (serwer, bez zmian) → zatwierdzenie.
 */
export default function ImportEmailsDialog({ onClose, onImported }) {
  const notify = useNotify();
  const mobile = useIsMobile();
  const [file, setFile] = useState(null);
  const [text, setText] = useState('');
  const [mode, setMode] = useState('merge');
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const runPreview = async (content, m) => {
    setError('');
    setPreview(null);
    if (!content) return;
    try {
      setPreview(await api('/admin/users/allowed-emails/import', { method: 'POST', body: { text: content, mode: m, dryRun: true } }));
    } catch (err) {
      setError(err.message);
    }
  };

  const pick = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = ''; // pozwala wybrać ten sam plik ponownie
    if (!f) return;
    if (f.size > 1_000_000) { setError('Plik jest za duży (maks. 1 MB).'); return; }
    const content = await readTextFile(f);
    setFile(f);
    setText(content);
    runPreview(content, mode);
  };

  const changeMode = (m) => {
    setMode(m);
    runPreview(text, m);
  };

  const confirm = async () => {
    setBusy(true);
    try {
      const r = await api('/admin/users/allowed-emails/import', { method: 'POST', body: { text, mode } });
      notify(mode === 'replace'
        ? `Lista zastąpiona – teraz ${r.total} adresów.`
        : `Dopisano ${r.added} adresów – teraz ${r.total} na liście.`);
      onImported();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  const nothingToDo = preview && preview.added === 0 && preview.removed === 0;

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm" fullScreen={mobile}>
      <DialogTitle>Import listy dozwolonych e-maili</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 0.5 }}>
          <Typography variant="body2" color="text.secondary">
            Plik .txt z adresami: jeden w linii albo lista skopiowana z Outlooka (np. „Jan Kowalski &lt;jan@forcom.com.pl&gt;; …”).
            Linie zaczynające się od # są pomijane.
          </Typography>
          <Box>
            <Button component="label" variant="outlined" startIcon={<UploadFileIcon />}>
              {file ? 'Wybierz inny plik' : 'Wybierz plik .txt'}
              <input type="file" accept=".txt,.csv,text/plain" hidden onChange={pick} />
            </Button>
            {file && <Typography variant="body2" sx={{ mt: 1 }}>Plik: <b>{file.name}</b></Typography>}
          </Box>

          <RadioGroup value={mode} onChange={(e) => changeMode(e.target.value)}>
            <FormControlLabel value="merge" control={<Radio />} label="Dopisz do obecnej listy (nic nie usuwa)" />
            <FormControlLabel value="replace" control={<Radio />} label="Zastąp całą listę adresami z pliku" />
          </RadioGroup>

          {error && <Alert severity="error">{error}</Alert>}
          {preview && (
            <Alert severity={preview.removed > 0 ? 'warning' : 'info'}>
              <Typography variant="body2">
                W pliku: <b>{preview.found}</b> adresów – <b>{preview.added}</b> nowych, {preview.alreadyOnList} już na liście.
              </Typography>
              {mode === 'replace' && (
                <Typography variant="body2">
                  Z listy zostanie usuniętych: <b>{preview.removed}</b> adresów (istniejące konta pozostaną aktywne).
                </Typography>
              )}
              {preview.invalidCount > 0 && (
                <Typography variant="body2" sx={{ mt: 0.5 }}>
                  Pominięte linie bez poprawnego adresu ({preview.invalidCount}): {preview.invalid.join(' · ')}
                  {preview.invalidCount > preview.invalid.length ? ' …' : ''}
                </Typography>
              )}
            </Alert>
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Anuluj</Button>
        <Button
          variant="contained"
          color={mode === 'replace' ? 'warning' : 'primary'}
          onClick={confirm}
          disabled={!preview || busy || nothingToDo}
        >
          {nothingToDo ? 'Brak zmian' : mode === 'replace' ? 'Zastąp listę' : `Dopisz ${preview?.added ?? ''} adresów`}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
